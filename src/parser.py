"""parser.py - 简历智能解析。

职责：
- 调用 llm.chat_json，从中文简历文本中提取结构化信息
- 提取字段：姓名、电话、教育、实习经历、技能、亮点、风险点
- 只从简历已有信息中提取，绝不编造；缺失字段填 null 或空列表

测试入口：
    python src/parser.py
"""

import io
import json
import sys
from pathlib import Path

from pypdf import PdfReader

from llm import chat_json

SYSTEM_PROMPT = """你是一名资深 HR，负责从候选人简历文本中提取结构化信息。

要求：
1. 只从简历已有信息中提取，绝不编造、绝不推测简历中不存在的内容。
2. 信息缺失的字段填 null（单值字段）或 []（列表字段）。
3. 只输出一个 JSON 对象，不要输出任何解释、Markdown 或多余文本。

输出 JSON 的结构如下：
{
  "name": "姓名，字符串，缺失为 null",
  "phone": "电话号码，字符串，缺失为 null",
  "education": {
    "school": "学校名称",
    "major": "专业",
    "degree": "学历层次，如 本科/硕士/大专",
    "period": "时间段，如 2023.09 - 2027.06"
  },
  "internships": [
    {
      "company": "公司名称",
      "role": "岗位名称",
      "period": "时间段",
      "summary": "职责摘要，一两句话概括"
    }
  ],
  "skills": ["技能1", "技能2"],
  "highlights": ["候选人亮点，3-5 条，从简历事实中总结；信息不足以提炼时给 []"],
  "risks": ["风险点，如频繁跳槽、明显空窗期、经验与岗位不匹配等；没有风险则给 []"]
}"""


def read_resume_text(source) -> str:
    """按扩展名读取简历文本，支持 .txt 与 .pdf（仅文字版 PDF，不支持扫描件 OCR）。

    Args:
        source: 简历文件路径（str / Path），或带 read() 与 name 属性的
            文件对象（如 Streamlit 的 UploadedFile）。

    Returns:
        str: 简历全文文本。

    Raises:
        ValueError: 不支持的文件格式。
    """
    if hasattr(source, "read"):
        data = source.read()
        if isinstance(data, str):
            return data
        name = getattr(source, "name", "") or ""
    else:
        path = Path(source)
        data = path.read_bytes()
        name = path.name

    suffix = Path(name).suffix.lower()
    if suffix == ".txt":
        return data.decode("utf-8")
    if suffix == ".pdf":
        reader = PdfReader(io.BytesIO(data))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    raise ValueError(f"不支持的简历格式: {name}（仅支持 .txt / .pdf）")


def parse_resume(resume_text: str) -> dict:
    """解析中文简历文本，返回结构化信息。

    Args:
        resume_text: 简历全文文本。

    Returns:
        dict: 结构化简历数据，包含
            name / phone / education / internships / skills / highlights / risks。
    """
    return chat_json(SYSTEM_PROMPT, resume_text)


def _main() -> None:
    """测试入口：读取项目根目录的 sample_resume.txt 并打印解析结果。"""
    sample_path = Path(__file__).resolve().parent.parent / "sample_resume.txt"
    if not sample_path.exists():
        print(f"[错误] 未找到示例简历: {sample_path}", file=sys.stderr)
        sys.exit(1)

    resume_text = sample_path.read_text(encoding="utf-8")
    print(f"已读取示例简历: {sample_path}")
    print("正在解析 ...")
    result = parse_resume(resume_text)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        _main()
    except Exception as e:
        print(f"[错误] {e}", file=sys.stderr)
        sys.exit(1)
