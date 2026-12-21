"""Resume text extraction and structured parsing.

Phase 0 keeps the existing .txt / text-PDF behavior; Phase 1 adds DOCX,
Markdown canonical documents, evidence/confidence, and persistence.
"""

import io
from pathlib import Path
from typing import Any, Protocol, runtime_checkable

from pypdf import PdfReader

from app.services.llm import chat_json
from app.services.schemas import ResumeParse, validate_llm_output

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


@runtime_checkable
class UploadLike(Protocol):
    """Minimal file-like protocol compatible with upload objects."""

    name: str

    def read(self) -> bytes | str: ...


def read_resume_text(source: str | Path | UploadLike) -> str:
    """Read resume text from a path or upload-like object.

    Supported formats: ``.txt`` and text-based ``.pdf`` (no OCR for scanned PDFs).
    """
    if hasattr(source, "read"):
        upload = source  # type: ignore[assignment]
        data = upload.read()
        if isinstance(data, str):
            return data
        name = getattr(upload, "name", "") or ""
    else:
        path = Path(source)
        data = path.read_bytes()
        name = path.name

    suffix = Path(name).suffix.lower()
    if suffix == ".txt":
        assert isinstance(data, bytes)
        return data.decode("utf-8")
    if suffix == ".pdf":
        assert isinstance(data, bytes)
        reader = PdfReader(io.BytesIO(data))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    raise ValueError(f"不支持的简历格式: {name}（仅支持 .txt / .pdf）")


def parse_resume(resume_text: str) -> dict[str, Any]:
    """Parse resume text into a validated structured dictionary."""
    raw = chat_json(SYSTEM_PROMPT, resume_text)
    return validate_llm_output(ResumeParse, raw, "简历解析")
