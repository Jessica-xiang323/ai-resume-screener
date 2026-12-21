"""Interview follow-up question generation (Phase 0 baseline)."""

import json
from typing import Any

from app.services.llm import chat_json
from app.services.schemas import InterviewQuestions, validate_llm_output

SYSTEM_PROMPT = """你是一名资深面试官，负责根据候选人的简历、目标岗位要求和匹配结果设计面试问题。

要求：
1. highlight_questions：3 个问题，针对候选人简历中的亮点进行深挖追问，
   目的是核实亮点是真本事还是包装（追问细节、数据、过程，而不是开放式闲聊）。
2. risk_questions：3 个问题，针对简历中的风险点或匹配结果中的缺口（如空窗期、
   频繁跳槽、能力短板、与岗位不匹配的经历）设计验证性问题，目的是核实事实、
   探明真实原因，语气专业不带攻击性。
3. 每个问题必须附一句"考察点"说明，说明该问题要核实或考察什么。
4. 问题要专业、具体、能核实真伪：结合简历中的具体事实（公司、项目、数字）提问，
   不允许编造简历中不存在的信息。
5. 只输出一个 JSON 对象，不要输出任何解释、Markdown 或多余文本。

输出 JSON 的结构如下：
{
  "highlight_questions": [
    {"question": "深挖追问的问题", "focus": "考察点：一句话说明"}
  ],
  "risk_questions": [
    {"question": "验证性问题", "focus": "考察点：一句话说明"}
  ]
}"""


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
    if llm_config:
        raw = chat_json(SYSTEM_PROMPT, user_content, llm_config=llm_config)
    else:
        raw = chat_json(SYSTEM_PROMPT, user_content)
    return validate_llm_output(InterviewQuestions, raw, "面试问题生成")
