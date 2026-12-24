"""JD parsing and resume-to-JD matching helpers."""

from __future__ import annotations

import json
from typing import Any

from app.prompts import load_prompt
from app.services.llm import chat_json
from app.services.schemas import JDParse, MatchResult, validate_llm_output


def parse_jd(jd_text: str, llm_config: dict[str, Any] | None = None) -> dict[str, Any]:
    """Parse JD text into a validated structured dictionary."""
    if llm_config:
        raw = chat_json(load_prompt("jd_parse"), jd_text, llm_config=llm_config)
    else:
        raw = chat_json(load_prompt("jd_parse"), jd_text)
    return validate_llm_output(JDParse, raw, "JD 解析")


def match(jd: dict[str, Any], resume: dict[str, Any]) -> dict[str, Any]:
    """Score a structured resume against a structured JD."""
    user_content = (
        "【岗位要求】\n"
        f"{json.dumps(jd, ensure_ascii=False)}\n\n"
        "【候选人简历】\n"
        f"{json.dumps(resume, ensure_ascii=False)}"
    )
    raw = chat_json(load_prompt("job_match"), user_content)
    return validate_llm_output(MatchResult, raw, "人岗匹配")
