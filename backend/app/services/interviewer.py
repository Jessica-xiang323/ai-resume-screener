"""Interview follow-up question generation."""

from __future__ import annotations

import json
from typing import Any

from app.prompts import load_prompt
from app.services.llm import chat_json
from app.services.schemas import InterviewQuestions, validate_llm_output


def generate_questions(
    jd: dict[str, Any],
    resume: dict[str, Any],
    match_result: dict[str, Any],
    llm_config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate highlight and risk verification questions for one candidate."""
    user_content = (
        "【岗位要求】\n"
        f"{json.dumps(jd, ensure_ascii=False)}\n\n"
        "【候选人简历】\n"
        f"{json.dumps(resume, ensure_ascii=False)}\n\n"
        "【人岗匹配结果】\n"
        f"{json.dumps(match_result, ensure_ascii=False)}"
    )
    prompt = load_prompt("interview_questions")
    if llm_config:
        raw = chat_json(prompt, user_content, llm_config=llm_config)
    else:
        raw = chat_json(prompt, user_content)
    return validate_llm_output(InterviewQuestions, raw, "面试问题生成")
