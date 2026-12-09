"""matcher.py - JD 解析与人岗匹配打分。

职责：
- parse_jd：从 JD 文本中提取岗位名、硬性要求、核心要求、加分项
- match：对照 JD 与结构化简历打分（1-10），输出匹配点、缺口与一句话评价
- 评分规则固定在 system prompt 中，保证严格且前后一致

测试入口：
    python src/matcher.py
"""

import json
import sys
from pathlib import Path

from llm import chat_json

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


def parse_jd(jd_text: str) -> dict:
    """解析 JD 文本，提取结构化要求。

    Args:
        jd_text: 岗位描述原文。

    Returns:
        dict: {"position", "must_have", "core_requirements", "bonus"}。
    """
    return chat_json(JD_SYSTEM_PROMPT, jd_text)


def match(jd: dict, resume: dict) -> dict:
    """对照 JD 给结构化简历打分。

    Args:
        jd: parse_jd 的返回结果。
        resume: parser.parse_resume 的返回结果。

    Returns:
        dict: {"score": 1-10 整数, "matched": [...], "unmatched": [...], "summary": ...}。
    """
    user_content = (
        "【岗位要求】\n"
        f"{json.dumps(jd, ensure_ascii=False)}\n\n"
        "【候选人简历】\n"
        f"{json.dumps(resume, ensure_ascii=False)}"
    )
    return chat_json(MATCH_SYSTEM_PROMPT, user_content)


def _main() -> None:
    """测试入口：读取根目录 sample_jd.txt 与 sample_resume.txt，打印匹配结果。"""
    root = Path(__file__).resolve().parent.parent
    jd_path = root / "sample_jd.txt"
    resume_path = root / "sample_resume.txt"
    for p in (jd_path, resume_path):
        if not p.exists():
            print(f"[错误] 未找到文件: {p}", file=sys.stderr)
            sys.exit(1)

    jd_text = jd_path.read_text(encoding="utf-8")
    resume_text = resume_path.read_text(encoding="utf-8")

    print("正在解析 JD ...")
    jd = parse_jd(jd_text)
    print("--- JD 解析结果 ---")
    print(json.dumps(jd, ensure_ascii=False, indent=2))

    print("\n正在解析简历 ...")
    from parser import parse_resume

    resume = parse_resume(resume_text)

    print("\n正在进行人岗匹配打分 ...")
    result = match(jd, resume)
    print("--- 匹配结果 ---")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        _main()
    except Exception as e:
        print(f"[错误] {e}", file=sys.stderr)
        sys.exit(1)
