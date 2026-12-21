"""Resume ingestion: PDF/TXT/DOCX -> Markdown + evidence-backed JSON."""

from __future__ import annotations

import hashlib
import io
import re
from pathlib import Path
from typing import Any

from docx import Document as DocxDocument
from pypdf import PdfReader
from sqlalchemy.orm import Session

from app.models import Candidate, ResumeDocument
from app.services.llm import chat_json
from app.services.schemas import EnrichedResume, validate_llm_output

PARSER_VERSION = "v2-evidence"
SUPPORTED_SUFFIXES = {".txt", ".pdf", ".docx"}
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}

EXTRACT_SYSTEM_PROMPT = """你是一名严谨的 HR 简历结构化抽取器。只依据简历原文抽取信息，绝不编造。

输出要求：
1. 只输出一个 JSON 对象，不要输出解释或 Markdown。
2. 每个标量字段使用 {"value": 值, "evidence": "简历原文中的证据片段", "confidence": 0~1 的小数} 结构；无法确定时 value 为 null、evidence 为 null、confidence 为 0。
3. skills 为数组，每项为 {"value": "技能名", "evidence": "原文片段", "confidence": 0.9}。
4. work_experiences（工作/实习经历）与 projects（项目经历）为数组，每项包含 company、role、period、summary、evidence。
5. years_experience 为工作年限数字（实习可折算成小数，不确定为 null）；age 为数字；degree 取值 大专/本科/硕士/博士/其他。
6. 顶层键必须包含：name, phone, email, age, degree, school, major, city, availability, years_experience, skills, work_experiences, projects, candidate_summary。"""


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def normalize_phone(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"\D", "", value)


def extract_text(filename: str, data: bytes) -> str:
    """Extract raw text from txt / text PDF / docx, rejecting images and scans."""
    suffix = Path(filename).suffix.lower()
    if suffix in IMAGE_SUFFIXES:
        raise ValueError("暂不支持图片格式简历（OCR 将在后续版本支持）")
    if suffix == ".txt":
        return data.decode("utf-8", errors="replace")
    if suffix == ".pdf":
        reader = PdfReader(io.BytesIO(data))
        text = "\n".join(page.extract_text() or "" for page in reader.pages).strip()
        if not text:
            raise ValueError("PDF 未提取到文字，可能是扫描版/图片版（暂不支持 OCR）")
        return text
    if suffix == ".docx":
        document = DocxDocument(io.BytesIO(data))
        parts = [paragraph.text for paragraph in document.paragraphs]
        for table in document.tables:
            for row in table.rows:
                parts.append(" | ".join(cell.text.strip() for cell in row.cells))
        return "\n".join(parts).strip()
    raise ValueError(f"不支持的简历格式: {filename}（支持 .txt / .pdf / .docx）")


def to_markdown(raw_text: str) -> str:
    """Normalize extracted resume text into a readable Markdown document."""
    lines: list[str] = []
    for line in raw_text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        stripped = line.strip()
        section = re.match(r"^【(.+)】$", stripped)
        if section:
            lines.append(f"## {section.group(1)}")
        else:
            lines.append(line.rstrip())
    text = "\n".join(lines)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return text + "\n"


def extract_structured(markdown_text: str, chat_fn: Any | None = None) -> dict[str, Any]:
    """Call the LLM to extract an evidence-backed structured profile."""
    chat = chat_fn or chat_json
    raw = chat(EXTRACT_SYSTEM_PROMPT, markdown_text)
    return validate_llm_output(EnrichedResume, raw, "简历结构化")


def _value_of(field: Any) -> Any:
    if isinstance(field, dict):
        return field.get("value")
    return field


def _clean_str(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _find_or_create_candidate(
    db: Session, structured: dict[str, Any]
) -> tuple[Candidate, bool]:
    name = _clean_str(_value_of(structured.get("name")))
    phone = _clean_str(_value_of(structured.get("phone")))
    email = _clean_str(_value_of(structured.get("email")))
    normalized_phone = normalize_phone(phone)
    normalized_email = email.lower() if email else ""

    candidate: Candidate | None = None
    if normalized_phone:
        candidate = (
            db.query(Candidate).filter(Candidate.phone == normalized_phone).first()
        )
    if candidate is None and normalized_email:
        candidate = db.query(Candidate).filter(Candidate.email == normalized_email).first()
    if candidate is not None:
        if not candidate.name and name:
            candidate.name = name
        if not candidate.phone and normalized_phone:
            candidate.phone = normalized_phone
        if not candidate.email and normalized_email:
            candidate.email = normalized_email
        return candidate, False

    candidate = Candidate(
        name=name,
        phone=normalized_phone or None,
        email=normalized_email or None,
    )
    db.add(candidate)
    db.flush()
    return candidate, True


def ingest_resume(
    db: Session,
    filename: str,
    data: bytes,
    mime: str | None = None,
    chat_fn: Any | None = None,
) -> dict[str, Any]:
    """Parse and persist one resume file. Duplicate file hashes are reused."""
    digest = sha256_bytes(data)
    existing = (
        db.query(ResumeDocument).filter(ResumeDocument.sha256 == digest).first()
    )
    if existing is not None:
        return {
            "duplicate": True,
            "document_id": existing.id,
            "candidate_id": existing.candidate_id,
            "filename": existing.filename,
            "structured": existing.structured_json,
        }

    raw_text = extract_text(filename, data)
    markdown = to_markdown(raw_text)
    structured = extract_structured(markdown, chat_fn=chat_fn)
    candidate, candidate_created = _find_or_create_candidate(db, structured)
    document = ResumeDocument(
        candidate_id=candidate.id,
        filename=filename,
        sha256=digest,
        mime=mime,
        markdown_text=markdown,
        structured_json=structured,
        status="parsed",
        parser_version=PARSER_VERSION,
    )
    db.add(document)
    db.commit()
    db.refresh(document)
    return {
        "duplicate": False,
        "candidate_created": candidate_created,
        "document_id": document.id,
        "candidate_id": candidate.id,
        "filename": document.filename,
        "structured": structured,
    }
