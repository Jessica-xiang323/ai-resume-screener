"""interviewer.py - 面试题生成。

职责：
- 基于 JD、结构化简历和匹配结果，生成针对性的面试问题
- highlight_questions：针对候选人亮点的深挖追问（3 个）
- risk_questions：针对风险点的验证性问题（3 个）
- 问题要求专业、可核实真伪，每个问题附"考察点"说明

测试入口（串联全流程）：
    python src/interviewer.py
"""

import json
import sys
from pathlib import Path

from llm import chat_json
from matcher import match, parse_jd
from parser import parse_resume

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


def generate_questions(jd: dict, resume: dict, match_result: dict) -> dict:
    """生成针对亮点与风险点的面试问题。

    Args:
        jd: matcher.parse_jd 的返回结果。
        resume: parser.parse_resume 的返回结果。
        match_result: matcher.match 的返回结果（用于定位风险/缺口）。

    Returns:
        dict: {
            "highlight_questions": [{"question", "focus"} x3],
            "risk_questions": [{"question", "focus"} x3],
        }
    """
    user_content = (
        "【岗位要求】\n"
        f"{json.dumps(jd, ensure_ascii=False)}\n\n"
        "【候选人简历】\n"
        f"{json.dumps(resume, ensure_ascii=False)}\n\n"
        "【人岗匹配结果】\n"
        f"{json.dumps(match_result, ensure_ascii=False)}"
    )
    return chat_json(SYSTEM_PROMPT, user_content)


def _main() -> None:
    """测试入口：解析 JD → 解析简历 → 匹配打分 → 生成面试问题。"""
    root = Path(__file__).resolve().parent.parent
    jd_path = root / "sample_jd.txt"
    resume_path = root / "sample_resume.txt"
    for p in (jd_path, resume_path):
        if not p.exists():
            print(f"[错误] 未找到文件: {p}", file=sys.stderr)
            sys.exit(1)

    jd_text = jd_path.read_text(encoding="utf-8")
    resume_text = resume_path.read_text(encoding="utf-8")

    print("步骤 1/3：解析 JD ...")
    jd = parse_jd(jd_text)

    print("步骤 2/3：解析简历 ...")
    resume = parse_resume(resume_text)

    print("步骤 3/3：人岗匹配打分 ...")
    match_result = match(jd, resume)
    print(f"匹配得分: {match_result.get('score')}")
    print(f"总体评价: {match_result.get('summary')}")

    print("\n生成面试问题 ...")
    questions = generate_questions(jd, resume, match_result)

    print("\n=== 亮点深挖问题 ===")
    for i, q in enumerate(questions.get("highlight_questions", []), 1):
        print(f"{i}. {q.get('question')}")
        print(f"   [考察点] {q.get('focus')}")

    print("\n=== 风险验证问题 ===")
    for i, q in enumerate(questions.get("risk_questions", []), 1):
        print(f"{i}. {q.get('question')}")
        print(f"   [考察点] {q.get('focus')}")


if __name__ == "__main__":
    try:
        _main()
    except Exception as e:
        print(f"[错误] {e}", file=sys.stderr)
        sys.exit(1)
