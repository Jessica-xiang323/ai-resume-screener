"""JD parsing and resume-to-JD matching (Phase 0 baseline).

Phase 4 replaces this free-form 1-10 scoring with config-driven hard filters,
per-dimension evidence-backed scoring, and deterministic weighted aggregation.
"""

import json
from typing import Any

from app.services.llm import chat_json
from app.services.schemas import JDParse, MatchResult, validate_llm_output

JD_SYSTEM_PROMPT = """你是一名资深 HR，负责解析岗位描述（JD）。

要求：
1. 只从 JD 原文提取，不编造 JD 中没有的要求。
2. 严格区分：硬性要求（must_have，不满足基本不考虑）与核心要求（core_requirements，重要但可协商）、加分项（bonus）。
3. 只输出一个 JSON 对象，不要输出任何解释、Markdown 或多余文本。

输出 JSON 的结构如下：
{
  "position": "岗位名称",
  "must_have": ["硬性要求1", "硬性要求2"],
  "core_requirements": ["核心要求1", "核心要求2"],
  "bonus": ["加分项1", "加分项2"]
}
某类要求在 JD 中不存在时给 []。"""

MATCH_SYSTEM_PROMPT = """你是一名资深 HR，负责根据岗位要求给候选人简历打分。

评分规则（必须严格遵守）：
1. 对照 JD 的 must_have 硬性要求逐条核对，每一条不满足都要明显扣分；
   只要存在未满足的硬性要求，总分不得高于 5 分。
2. core_requirements 满足程度决定分数区间：全部满足可到 8-10 分，
   大部分满足 6-8 分，过半不满足不超过 4 分。
3. bonus 加分项满足可在最终分数上适当加成，但不能弥补硬性要求的缺失。
4. 评分要严格且前后一致：同样的简历和 JD 必须得到同样的分数，不要凭感觉浮动。
5. matched 列出简历中与 JD 对应的具体证据（引用简历事实），unmatched 列出
   未满足的要求及原因。没有匹配点/缺口时给 []。
6. 只从简历已有信息判断，绝不编造；只输出一个 JSON 对象，不要输出任何解释。

输出 JSON 的结构如下：
{
  "score": 1-10 的整数,
  "matched": ["匹配点1（含简历中的具体证据）", "..."],
  "unmatched": ["未满足的要求及原因1", "..."],
  "summary": "一句话总体评价"
}"""


def parse_jd(jd_text: str) -> dict[str, Any]:
    """Parse JD text into a validated structured dictionary."""
    raw = chat_json(JD_SYSTEM_PROMPT, jd_text)
    return validate_llm_output(JDParse, raw, "JD 解析")


def match(jd: dict[str, Any], resume: dict[str, Any]) -> dict[str, Any]:
    """Score a structured resume against a structured JD."""
    user_content = (
        "【岗位要求】\n"
        f"{json.dumps(jd, ensure_ascii=False)}\n\n"
        "【候选人简历】\n"
        f"{json.dumps(resume, ensure_ascii=False)}"
    )
    raw = chat_json(MATCH_SYSTEM_PROMPT, user_content)
    return validate_llm_output(MatchResult, raw, "人岗匹配")
