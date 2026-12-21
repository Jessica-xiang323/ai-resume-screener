"""Phased screening engine: hard filter DSL, soft match, quality, tags, runs, review."""

from __future__ import annotations

import json
import re
from typing import Any, Callable

from sqlalchemy.orm import Session

from app.models import (
    Candidate,
    Evaluation,
    JobRequirement,
    ResumeDocument,
    ScreeningRun,
    SyncOutbox,
    TalentPoolEntry,
    utcnow,
)
from app.services import config_store
from app.services.interviewer import generate_questions
from app.services.llm import chat_json
from app.services.schemas import DimensionEvaluation, TagEvaluation, validate_llm_output

ChatFn = Callable[[str, str], dict[str, Any]]


def _unwrap(field: Any) -> Any:
    if isinstance(field, dict) and "value" in field:
        return field.get("value")
    return field


def _first_number(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if value is None:
        return None
    match = re.search(r"-?\d+(?:\.\d+)?", str(value))
    return float(match.group(0)) if match else None


def flatten_profile(structured: dict[str, Any]) -> dict[str, Any]:
    """Flatten evidence-backed structured JSON into hard-filter fields."""
    data = structured or {}
    profile: dict[str, Any] = {}
    for key in (
        "name",
        "phone",
        "email",
        "degree",
        "school",
        "major",
        "city",
        "availability",
    ):
        value = _unwrap(data.get(key))
        if value not in (None, ""):
            profile[key] = str(value).strip()
    for key in ("age", "years_experience"):
        value = _first_number(_unwrap(data.get(key)))
        if value is not None:
            profile[key] = value
    skills = []
    for item in data.get("skills") or []:
        value = _unwrap(item)
        if value not in (None, ""):
            skills.append(str(value).strip())
    profile["skills"] = skills
    if "degree" in profile:
        profile["education.degree"] = profile["degree"]
    return profile


def _lookup(profile: dict[str, Any], field: str) -> Any:
    if field in profile:
        return profile[field]
    current: Any = profile
    for part in field.split("."):
        if not isinstance(current, dict) or part not in current:
            return None
        current = current[part]
    return current


def _norm(value: Any) -> Any:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value)
    return str(value).strip().lower()


def _to_set(values: Any) -> list[Any]:
    if values is None:
        return []
    if isinstance(values, (list, tuple, set)):
        return list(values)
    return [values]


def evaluate_condition(condition: dict[str, Any], profile: dict[str, Any]) -> dict[str, Any]:
    """Evaluate one hard-filter condition against a flattened profile."""
    field = str(condition.get("field", ""))
    operator = str(condition.get("operator", "eq")).lower()
    label = str(condition.get("label") or field)
    current = _lookup(profile, field)
    if current is None or current == "" or current == []:
        return {
            "field": field,
            "label": label,
            "operator": operator,
            "status": "unverified",
            "detail": f"{label} 信息缺失，待人工确认",
        }

    expected = condition.get("values")
    if expected is None and "value" in condition:
        expected = [condition.get("value")]
    values = _to_set(expected)
    ok = False
    if operator == "eq":
        ok = _norm(current) == _norm(values[0] if values else None)
    elif operator == "ne":
        ok = _norm(current) != _norm(values[0] if values else None)
    elif operator == "in":
        if isinstance(current, list):
            allowed = {_norm(v) for v in values}
            ok = any(_norm(item) in allowed for item in current)
        else:
            ok = _norm(current) in {_norm(v) for v in values}
    elif operator == "not_in":
        if isinstance(current, list):
            allowed = {_norm(v) for v in values}
            ok = not any(_norm(item) in allowed for item in current)
        else:
            ok = _norm(current) not in {_norm(v) for v in values}
    elif operator in ("gte", "lte", "gt", "lt"):
        left = _first_number(current)
        right = _first_number(values[0] if values else None)
        if left is None or right is None:
            return {
                "field": field,
                "label": label,
                "operator": operator,
                "status": "unverified",
                "detail": f"{label} 无法解析为数字，待人工确认",
            }
        if operator == "gte":
            ok = left >= right
        elif operator == "lte":
            ok = left <= right
        elif operator == "gt":
            ok = left > right
        else:
            ok = left < right
    elif operator == "contains":
        needles = [_norm(v) for v in values]
        if isinstance(current, list):
            ok = any(
                any(n in _norm(item) or _norm(item) == n for n in needles) for item in current
            )
        else:
            ok = any(n in _norm(current) for n in needles)
    elif operator == "exists":
        ok = True
    else:
        raise ValueError(f"不支持的硬筛操作符: {operator}")

    return {
        "field": field,
        "label": label,
        "operator": operator,
        "status": "passed" if ok else "failed",
        "detail": f"{label} {'满足' if ok else '不满足'}条件",
    }


def evaluate_hard_filters(config: dict[str, Any], profile: dict[str, Any]) -> dict[str, Any]:
    """Evaluate grouped hard-filter rules; missing values become ``unverified``."""
    groups = (config.get("hard_filters") or {}).get("groups") or []
    triggered: list[dict[str, Any]] = []
    final_status = "passed"

    for group in groups:
        conditions = [
            condition
            for condition in (group.get("conditions") or [])
            if condition.get("enabled", True)
        ]
        if not conditions:
            continue
        results = [evaluate_condition(condition, profile) for condition in conditions]
        statuses = [item["status"] for item in results]
        logic = str(group.get("logic", "and")).lower()
        if logic == "or":
            if "passed" in statuses:
                group_status = "passed"
            elif "unverified" in statuses:
                group_status = "unverified"
            else:
                group_status = "failed"
        else:
            if "failed" in statuses:
                group_status = "failed"
            elif "unverified" in statuses:
                group_status = "unverified"
            else:
                group_status = "passed"
        triggered.extend({**item, "group_status": group_status} for item in results)
        if group_status == "failed":
            final_status = "failed"
        elif group_status == "unverified" and final_status != "failed":
            final_status = "unverified"

    return {"status": final_status, "triggered": triggered}


def _weighted_score(
    dimension_items: list[dict[str, Any]],
    result_dimensions: list[dict[str, Any]],
) -> tuple[float, list[dict[str, Any]]]:
    by_key = {str(item.get("key")): item for item in result_dimensions}
    enriched: list[dict[str, Any]] = []
    total_weight = 0.0
    weighted = 0.0
    for item in dimension_items:
        key = str(item.get("key"))
        weight = float(item.get("weight", 1))
        found = by_key.get(key)
        if found is None:
            score = 1.0
            evidence = ""
            confidence = None
            reason = "模型未返回该维度，按最低分处理"
        else:
            score = float(found.get("score", 1))
            evidence = found.get("evidence", "")
            confidence = found.get("confidence")
            reason = found.get("reason", "")
        total_weight += weight
        weighted += (score / 5.0) * weight
        enriched.append(
            {
                "key": key,
                "label": item.get("label", key),
                "weight": weight,
                "score": score,
                "evidence": evidence,
                "confidence": confidence,
                "reason": reason,
            }
        )
    total = round(weighted / total_weight * 100.0, 1) if total_weight > 0 else 0.0
    return total, enriched


def _dimension_prompt(items: list[dict[str, Any]], purpose: str) -> str:
    lines = "\n".join(
        f"- {item.get('key')}（{item.get('label', item.get('key'))}），权重 {item.get('weight')}"
        for item in items
    )
    return f"""你是一名资深招聘评估专家，请完成{purpose}。
请严格基于候选人简历证据，对下列维度逐项按 1-5 分评分（1=明显不足，3=基本符合，5=非常突出）：
{lines}

要求：
1. 每个维度必须给出 evidence（引用候选人简历原文片段）与 confidence（0~1）。
2. 只输出一个 JSON 对象，不要输出解释或 Markdown。
3. 输出结构：
{{"dimensions":[{{"key":"维度key","score":1-5,"evidence":"原文证据","confidence":0.8,"reason":"简短理由"}}],"summary":"一句话总结"}}"""


def _configured_chat(config: dict[str, Any]) -> ChatFn:
    llm_config = config.get("llm") if isinstance(config.get("llm"), dict) else None
    if not llm_config:
        return chat_json
    return lambda system_prompt, user_content: chat_json(
        system_prompt, user_content, llm_config=llm_config
    )


def evaluate_match(
    config: dict[str, Any],
    job: JobRequirement,
    structured: dict[str, Any],
    chat_fn: ChatFn | None = None,
) -> dict[str, Any]:
    """LLM scores each configured dimension; code computes the weighted 0-100 total."""
    items = list(config.get("soft_weights") or [])
    system_prompt = _dimension_prompt(items, "岗位匹配度评估")
    job_payload = {
        "title": job.title,
        "structured_jd": job.structured_json,
        "raw_jd": job.raw_jd,
        "business_context": job.business_context,
        "hiring_preferences": job.hiring_preferences,
        "internal_notes": job.internal_notes,
    }
    user_content = json.dumps(
        {"岗位信息": job_payload, "候选人结构化简历": structured},
        ensure_ascii=False,
    )
    chat = chat_fn or chat_json
    raw = chat(system_prompt, user_content)
    validated = validate_llm_output(DimensionEvaluation, raw, "岗位匹配评分")
    score, dimensions = _weighted_score(items, validated["dimensions"])
    return {"score": score, "dimensions": dimensions, "summary": validated.get("summary", "")}


def evaluate_quality(
    config: dict[str, Any],
    structured: dict[str, Any],
    chat_fn: ChatFn | None = None,
) -> dict[str, Any]:
    """Job-independent quality rubric; weighted 0-100 total computed in code."""
    items = list(config.get("quality_rubric") or [])
    system_prompt = _dimension_prompt(items, "候选人综合质量评估（与具体岗位无关）")
    user_content = json.dumps({"候选人结构化简历": structured}, ensure_ascii=False)
    chat = chat_fn or chat_json
    raw = chat(system_prompt, user_content)
    validated = validate_llm_output(DimensionEvaluation, raw, "候选人质量评分")
    score, dimensions = _weighted_score(items, validated["dimensions"])
    return {"score": score, "dimensions": dimensions, "summary": validated.get("summary", "")}


def evaluate_tags(
    config: dict[str, Any],
    structured: dict[str, Any],
    chat_fn: ChatFn | None = None,
) -> dict[str, Any]:
    """Assign job-independent profile tags constrained to the configured schema."""
    dimensions = (config.get("tags") or {}).get("dimensions") or []
    schema_lines: list[str] = []
    allowed: dict[str, set[str]] = {}
    for dimension in dimensions:
        key = str(dimension.get("key"))
        raw_values = [
            v if isinstance(v, dict) else {"value": str(v), "description": ""}
            for v in (dimension.get("values") or [])
        ]
        allowed[key] = {str(v.get("value")) for v in raw_values}
        values_text = "、".join(
            f"{v.get('value')}（{v.get('description') or '无说明'}）" for v in raw_values
        )
        schema_lines.append(f"- {key}（{dimension.get('label', key)}）可选值：{values_text}")
    system_prompt = f"""你是一名资深 HR 画像标签专家。请依据候选人简历给出与岗位无关的画像标签。
标签 schema 如下（只能从可选值中选择，每个维度可选 1 个或多个值，无法确定则不选）：
{chr(10).join(schema_lines)}

要求：
1. 每个标签必须给出 evidence（简历原文证据）与 confidence（0~1）。
2. 只输出一个 JSON 对象，不要输出解释或 Markdown。
3. 输出结构：{{"tags":[{{"dimension":"维度key","value":"标签值","confidence":0.8,"evidence":"原文证据"}}],"notes":"补充说明"}}"""
    chat = chat_fn or chat_json
    raw = chat(system_prompt, json.dumps({"候选人结构化简历": structured}, ensure_ascii=False))
    validated = validate_llm_output(TagEvaluation, raw, "画像标签生成")
    tags: list[dict[str, Any]] = []
    ignored: list[dict[str, Any]] = []
    for tag in validated.get("tags", []):
        dimension = str(tag.get("dimension", ""))
        value = str(tag.get("value", ""))
        if dimension in allowed and value in allowed[dimension]:
            tags.append({**tag, "dimension": dimension, "value": value})
        else:
            ignored.append(
                {"dimension": dimension, "value": value, "reason": "不在启用的标签 schema 中"}
            )
    return {"tags": tags, "ignored": ignored, "notes": validated.get("notes", "")}


def decide(config: dict[str, Any], match_score: float, quality_score: float) -> str:
    """Decide AI suggestion: passed / talent_pool / rejected."""
    match_threshold = float(config.get("match_threshold", 60))
    pool = config.get("talent_pool")
    if not isinstance(pool, dict):
        pool = {}
    min_quality = float(pool.get("min_quality", config.get("quality_threshold", 70)))
    max_match = float(pool.get("max_match", match_threshold))
    if match_score >= match_threshold:
        return "passed"
    if quality_score >= min_quality and match_score < max_match:
        return "talent_pool"
    return "rejected"


def evaluate_candidate(
    config: dict[str, Any],
    job: JobRequirement,
    structured: dict[str, Any],
    chat_fn: ChatFn | None = None,
) -> dict[str, Any]:
    """Run the 3-step evaluation for one candidate."""
    profile = flatten_profile(structured)
    hard_result = evaluate_hard_filters(config, profile)
    result: dict[str, Any] = {
        "hard_result": hard_result,
        "soft_result": None,
        "quality_result": None,
        "tags": None,
        "followups": None,
        "match_score": None,
        "quality_score": None,
        "ai_decision": "needs_review",
    }
    if hard_result["status"] == "failed":
        result["ai_decision"] = "rejected"
        return result
    if hard_result["status"] == "unverified":
        result["ai_decision"] = "needs_review"
        return result

    chat = chat_fn or _configured_chat(config)
    soft = evaluate_match(config, job, structured, chat_fn=chat)
    quality = evaluate_quality(config, structured, chat_fn=chat)
    tags = evaluate_tags(config, structured, chat_fn=chat)
    try:
        jd_for_questions = {
            "position": job.title,
            "must_have": (job.structured_json or {}).get("must_have", []),
            "core_requirements": (job.structured_json or {}).get("core_requirements", []),
            "bonus": (job.structured_json or {}).get("bonus", []),
        }
        match_summary = {
            "score": max(1, min(10, round(soft["score"] / 10.0))),
            "matched": [d["evidence"] for d in soft["dimensions"] if d.get("evidence")][:5],
            "unmatched": [],
            "summary": soft.get("summary", ""),
        }
        llm_config = config.get("llm") if isinstance(config.get("llm"), dict) else None
        followups = generate_questions(
            jd_for_questions, structured, match_summary, llm_config=llm_config
        )
    except Exception:
        followups = None

    result.update(
        {
            "soft_result": soft,
            "quality_result": quality,
            "tags": tags,
            "followups": followups,
            "match_score": soft["score"],
            "quality_score": quality["score"],
            "ai_decision": decide(config, soft["score"], quality["score"]),
        }
    )
    return result


def create_run(db: Session, job: JobRequirement) -> ScreeningRun:
    """Create a pending run with an immutable config snapshot."""
    published = config_store.ensure_seed(db)
    snapshot = config_store.effective_config(published.data, job.config_overrides)
    run = ScreeningRun(
        job_id=job.id,
        config_version_id=published.id,
        config_snapshot=snapshot,
        status="pending",
        stats={},
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def execute_run(db: Session, run_id: int) -> None:
    """Evaluate all candidates with at least one resume for a run."""
    run = db.get(ScreeningRun, run_id)
    if run is None:
        return
    run.status = "running"
    run.started_at = utcnow()
    db.commit()
    job = db.get(JobRequirement, run.job_id)
    stats: dict[str, Any] = {
        "total": 0,
        "passed": 0,
        "talent_pool": 0,
        "rejected": 0,
        "needs_review": 0,
        "errors": [],
    }
    try:
        candidates = db.query(Candidate).all()
        for candidate in candidates:
            document = (
                db.query(ResumeDocument)
                .filter(ResumeDocument.candidate_id == candidate.id)
                .order_by(ResumeDocument.created_at.desc(), ResumeDocument.id.desc())
                .first()
            )
            if document is None or job is None:
                continue
            stats["total"] += 1
            try:
                result = evaluate_candidate(
                    run.config_snapshot, job, document.structured_json or {}
                )
                evaluation = (
                    db.query(Evaluation)
                    .filter(Evaluation.run_id == run.id, Evaluation.candidate_id == candidate.id)
                    .first()
                )
                if evaluation is None:
                    evaluation = Evaluation(
                        run_id=run.id,
                        job_id=job.id,
                        candidate_id=candidate.id,
                        resume_document_id=document.id,
                    )
                    db.add(evaluation)
                evaluation.ai_decision = result["ai_decision"]
                evaluation.hard_result = result["hard_result"]
                evaluation.soft_result = result["soft_result"]
                evaluation.quality_result = result["quality_result"]
                evaluation.tags = result["tags"]
                evaluation.match_score = result["match_score"]
                evaluation.quality_score = result["quality_score"]
                evaluation.followups = result["followups"]
                stats[result["ai_decision"]] = stats.get(result["ai_decision"], 0) + 1
            except Exception as exc:
                stats["errors"].append({"candidate_id": candidate.id, "error": str(exc)})
        run.status = "completed"
    except Exception as exc:
        run.status = "failed"
        run.error = str(exc)
    finally:
        run.stats = stats
        run.finished_at = utcnow()
        db.commit()


def build_sync_payload(
    db: Session,
    evaluation: Evaluation,
    candidate: Candidate,
    job: JobRequirement,
) -> dict[str, Any]:
    """Build the Feishu row payload from the published field mapping."""
    published = config_store.ensure_seed(db)
    mapping = (published.data.get("field_mapping") or {}).get("feishu") or {}
    tags = (evaluation.tags or {}).get("tags") or []
    tags_text = "；".join(f"{t.get('dimension')}:{t.get('value')}" for t in tags)
    values = {
        "name": candidate.name or "",
        "phone": candidate.phone or "",
        "email": candidate.email or "",
        "job_title": job.title if job else "",
        "match_score": evaluation.match_score if evaluation.match_score is not None else 0,
        "quality_score": evaluation.quality_score if evaluation.quality_score is not None else 0,
        "tags": tags_text,
        "decision": evaluation.review_status,
        "ai_decision": evaluation.ai_decision,
    }
    payload: dict[str, Any] = {}
    for key, value in values.items():
        field_name = mapping.get(key) or key
        payload[field_name] = value
    payload["候选人ID"] = candidate.id
    payload["岗位ID"] = evaluation.job_id
    return payload


def review_evaluation(
    db: Session,
    evaluation: Evaluation,
    action: str,
    note: str | None = None,
) -> Evaluation:
    """Apply a human review decision and enqueue Feishu sync when needed."""
    mapping = {"approve": "approved", "reject": "rejected", "talent_pool": "talent_pool"}
    if action not in mapping:
        raise ValueError("审核动作必须是 approve / reject / talent_pool")
    status = mapping[action]
    evaluation.review_status = status
    evaluation.review_note = note
    candidate = db.get(Candidate, evaluation.candidate_id)
    job = db.get(JobRequirement, evaluation.job_id)
    if status == "talent_pool":
        entry = (
            db.query(TalentPoolEntry).filter_by(candidate_id=evaluation.candidate_id).first()
        )
        if entry is None:
            db.add(
                TalentPoolEntry(
                    candidate_id=evaluation.candidate_id,
                    source_job_id=evaluation.job_id,
                    evaluation_id=evaluation.id,
                    reason=note or "人工确认加入人才池",
                )
            )
        else:
            entry.source_job_id = evaluation.job_id
            entry.evaluation_id = evaluation.id
            entry.reason = note or entry.reason
    if status in ("approved", "talent_pool") and candidate is not None:
        target = "passed" if status == "approved" else "talent_pool"
        payload = build_sync_payload(db, evaluation, candidate, job) if job is not None else {}
        existing = (
            db.query(SyncOutbox)
            .filter_by(evaluation_id=evaluation.id, target_table=target)
            .first()
        )
        if existing is None:
            db.add(
                SyncOutbox(
                    evaluation_id=evaluation.id,
                    candidate_id=candidate.id,
                    job_id=evaluation.job_id,
                    target_table=target,
                    payload=payload,
                    status="pending",
                )
            )
        else:
            # Reuse the same outbox row so repeat approvals update the same
            # Feishu record instead of creating duplicate rows.
            existing.payload = payload
            existing.status = "pending"
            existing.last_error = None
    db.commit()
    db.refresh(evaluation)
    return evaluation
