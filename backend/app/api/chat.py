"""AI assistant endpoints: conversation history, chat completion, workspace context."""

from __future__ import annotations

import time
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import current_active_user
from app.db import get_db
from app.models import (
    Candidate,
    ChatConversation,
    ChatMessage,
    Evaluation,
    JobRequirement,
    TalentPoolEntry,
    User,
    utcnow,
)
from app.prompts import load_prompt
from app.services import config_store
from app.services.llm import chat_text_with_usage, estimate_tokens

router = APIRouter(prefix="/chat", tags=["chat"])

CHAT_CONTEXT_LIMIT = 128000
COMMAND_PROMPTS = {
    "/jd": "请把下面的 JD 拆解为岗位名称、必备要求、核心要求、加分项与核心职责，并输出清晰列表：",
    "/questions": "请基于下面的岗位与候选人信息，生成 3 个亮点深挖问题和 3 个风险核验问题，并注明考察点：",
    "/rubric": "请为下面的岗位设计 1–5 分行为锚定评分标准，包含每档可观察证据与通过线：",
}
EFFORT_TEMPERATURE = {
    "低": 0.1,
    "中": 0.4,
    "高": 0.8,
    "最高": 1.0,
    "Low": 0.1,
    "Medium": 0.4,
    "High": 0.8,
    "Extra": 0.95,
    "Max": 1.0,
}


class ChatMessageIn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatIn(BaseModel):
    messages: list[ChatMessageIn] = Field(min_length=1, max_length=40)
    conversation_id: int | None = None
    model: str | None = Field(default=None, max_length=100)
    effort: str | None = Field(default=None, max_length=20)


class ConversationRenameIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)


def _iso(value: Any) -> str | None:
    return value.isoformat() if value else None


def _conversation_out(conversation: ChatConversation) -> dict[str, Any]:
    messages = list(conversation.messages)
    preview = ""
    for message in reversed(messages):
        if message.role == "assistant" and message.content:
            preview = message.content[:80]
            break
    return {
        "id": conversation.id,
        "title": conversation.title or "新对话",
        "created_at": _iso(conversation.created_at),
        "updated_at": _iso(conversation.updated_at),
        "message_count": len(messages),
        "preview": preview,
    }


def _message_out(message: ChatMessage) -> dict[str, Any]:
    return {
        "id": message.id,
        "role": message.role,
        "content": message.content,
        "thought_seconds": message.thought_seconds,
        "usage": message.usage_json or {},
        "created_at": _iso(message.created_at),
    }


def _owned_conversation(db: Session, user_id: int, conversation_id: int) -> ChatConversation:
    conversation = db.get(ChatConversation, conversation_id)
    if conversation is None or conversation.user_id != user_id:
        raise HTTPException(status_code=404, detail="对话不存在")
    return conversation


def _chat_workspace_context(db: Session) -> str:
    """Compact, job-related workspace summary injected into the assistant prompt."""
    job_count = db.query(JobRequirement).count()
    candidate_count = db.query(Candidate).count()
    pending = db.query(Evaluation).filter(Evaluation.review_status == "pending").count()
    pool = db.query(TalentPoolEntry).count()
    jobs = db.query(JobRequirement).order_by(JobRequirement.id.desc()).limit(5).all()
    lines = [
        f"候选人 {candidate_count} 人，岗位 {job_count} 个，待审核 {pending} 条，人才池 {pool} 人。"
    ]
    if jobs:
        lines.append(
            "最近岗位："
            + "；".join(f"{job.title}（{job.city or '城市未填'}，{job.status}）" for job in jobs)
        )
    return "\n".join(lines)


def _expand_commands(history: list[dict[str, str]]) -> list[dict[str, str]]:
    """Expand shortcut commands for the model while keeping stored text unchanged."""
    expanded: list[dict[str, str]] = []
    for item in history:
        content = item["content"]
        if item["role"] == "user":
            for command, prompt in COMMAND_PROMPTS.items():
                if content == command or content.startswith(command + " ") or content.startswith(command + "\n"):
                    rest = content[len(command):].strip()
                    content = f"{prompt}\n{rest}".strip()
                    break
        expanded.append({"role": item["role"], "content": content})
    return expanded


def _title_from_content(content: str) -> str:
    cleaned = " ".join(content.strip().split())
    return (cleaned[:40] + "…") if len(cleaned) > 40 else (cleaned or "新对话")


@router.get("/conversations")
def list_conversations(
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    items = (
        db.query(ChatConversation)
        .filter(ChatConversation.user_id == user.id)
        .order_by(ChatConversation.updated_at.desc(), ChatConversation.id.desc())
        .limit(100)
        .all()
    )
    return [_conversation_out(item) for item in items]


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: int,
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    conversation = _owned_conversation(db, user.id, conversation_id)
    return {
        **_conversation_out(conversation),
        "messages": [_message_out(message) for message in conversation.messages],
    }


@router.patch("/conversations/{conversation_id}")
def rename_conversation(
    conversation_id: int,
    payload: ConversationRenameIn,
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    conversation = _owned_conversation(db, user.id, conversation_id)
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="标题不能为空")
    conversation.title = title[:120]
    conversation.updated_at = utcnow()
    db.commit()
    db.refresh(conversation)
    return _conversation_out(conversation)


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    conversation = _owned_conversation(db, user.id, conversation_id)
    db.delete(conversation)
    db.commit()
    return {"ok": True}


@router.post("")
def chat_completion(
    payload: ChatIn,
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Chat with the configured model; persist conversation history per user."""
    if payload.messages[-1].role != "user":
        raise HTTPException(status_code=400, detail="最后一条消息必须来自用户")
    latest_content = payload.messages[-1].content.strip()
    if not latest_content:
        raise HTTPException(status_code=400, detail="消息不能为空")

    conversation: ChatConversation | None = None
    if payload.conversation_id is not None:
        conversation = _owned_conversation(db, user.id, payload.conversation_id)
        history = [{"role": item.role, "content": item.content} for item in conversation.messages]
        history.append({"role": "user", "content": latest_content})
        title = conversation.title
    else:
        history = [
            {"role": item.role, "content": item.content} for item in payload.messages
        ]
        title = _title_from_content(
            next((item.content for item in payload.messages if item.role == "user"), latest_content)
        )

    published = config_store.ensure_seed(db)
    draft = config_store.get_draft(db)
    effective = draft.data if draft else published.data
    llm_config = dict(effective.get("llm") or {}) if isinstance(effective.get("llm"), dict) else {}
    if payload.model and payload.model.strip():
        llm_config["model"] = payload.model.strip()
    temperature = EFFORT_TEMPERATURE.get(payload.effort or "", 0.4)
    system_prompt = load_prompt("hr_assistant")
    workspace_context = _chat_workspace_context(db)
    full_system_prompt = (
        system_prompt
        + "\n\n【当前工作台上下文】\n"
        + workspace_context
        + "\n只引用以上真实数据；未提供的细节不要编造。"
    )
    model_history = _expand_commands(history)
    messages = [{"role": "system", "content": full_system_prompt}, *model_history]
    started_at = time.monotonic()
    try:
        reply, raw_usage = chat_text_with_usage(
            messages, llm_config=llm_config or None, temperature=temperature
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)[:500]) from exc
    thought_seconds = round(max(0.1, time.monotonic() - started_at), 1)

    instructions_tokens = estimate_tokens(system_prompt)
    workspace_tokens = estimate_tokens(workspace_context)
    conversation_tokens = sum(estimate_tokens(item["content"]) for item in model_history)
    prompt_tokens = int(raw_usage.get("prompt_tokens") or 0)
    reply_tokens = int(raw_usage.get("completion_tokens") or 0) or estimate_tokens(reply)
    total_tokens = int(raw_usage.get("total_tokens") or 0) or (
        instructions_tokens + workspace_tokens + conversation_tokens + reply_tokens
    )
    usage = {
        "context_limit": CHAT_CONTEXT_LIMIT,
        "total_tokens": total_tokens,
        "prompt_tokens": prompt_tokens or instructions_tokens + workspace_tokens + conversation_tokens,
        "completion_tokens": reply_tokens,
        "items": [
            {"key": "instructions", "label": "系统指令", "tokens": instructions_tokens},
            {"key": "workspace", "label": "工作台上下文", "tokens": workspace_tokens},
            {"key": "conversation", "label": "对话记录", "tokens": conversation_tokens},
            {"key": "reply", "label": "本次回复", "tokens": reply_tokens},
        ],
    }

    if conversation is None:
        conversation = ChatConversation(user_id=user.id, title=title, updated_at=utcnow())
        db.add(conversation)
        db.flush()
        for item in payload.messages:
            db.add(
                ChatMessage(
                    conversation_id=conversation.id,
                    role=item.role,
                    content=item.content,
                )
            )
    else:
        db.add(
            ChatMessage(
                conversation_id=conversation.id,
                role="user",
                content=latest_content,
            )
        )
        conversation.updated_at = utcnow()
        if not conversation.title:
            conversation.title = title

    assistant_message = ChatMessage(
        conversation_id=conversation.id,
        role="assistant",
        content=reply,
        thought_seconds=thought_seconds,
        usage_json=usage,
    )
    db.add(assistant_message)
    db.commit()
    db.refresh(conversation)
    db.refresh(assistant_message)

    return {
        "reply": reply,
        "model": llm_config.get("model") or "",
        "usage": usage,
        "conversation_id": conversation.id,
        "conversation_title": conversation.title,
        "message_id": assistant_message.id,
        "thought_seconds": thought_seconds,
    }
