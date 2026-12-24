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
from app.prompts import load_prompt
from app.services.llm import chat_json
from app.services.ocr import OcrUnavailable, ocr_image_bytes, ocr_pdf_bytes
from app.services.schemas import EnrichedResume, validate_llm_output

PARSER_VERSION = "v4-ocr"
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
SUPPORTED_SUFFIXES = {".txt", ".pdf", ".docx", *IMAGE_SUFFIXES}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def normalize_phone(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"\D", "", value)


def extract_text(filename: str, data: bytes) -> str:
    """Extract raw text from txt / PDF / docx / image resumes (local OCR fallback)."""
    suffix = Path(filename).suffix.lower()
    if suffix in IMAGE_SUFFIXES:
        try:
            text = ocr_image_bytes(data)
        except OcrUnavailable as exc:
            raise ValueError(str(exc)) from exc
        if not text:
            raise ValueError("图片简历未识别到文字，请确认图片清晰且包含简历正文")
        return text
    if suffix == ".txt":
        return data.decode("utf-8", errors="replace")
    if suffix == ".pdf":
        reader = PdfReader(io.BytesIO(data))
        text = "\n".join(page.extract_text() or "" for page in reader.pages).strip()
        if not text:
            try:
                text = ocr_pdf_bytes(data)
            except OcrUnavailable as exc:
                raise ValueError(str(exc)) from exc
            if not text:
                raise ValueError("扫描版 PDF 未识别到文字，请确认页面清晰且包含简历正文")
        return text
    if suffix == ".docx":
        document = DocxDocument(io.BytesIO(data))
        parts = [paragraph.text for paragraph in document.paragraphs]
        for table in document.tables:
            for row in table.rows:
                parts.append(" | ".join(cell.text.strip() for cell in row.cells))
        return "\n".join(parts).strip()
    raise ValueError(f"不支持的简历格式: {filename}（支持 .txt / .pdf / .docx / .png / .jpg / .jpeg / .webp / .bmp）")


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


SKILL_KEYWORDS: tuple[str, ...] = (
    "Python", "Java", "Go", "C++", "C#", "JavaScript", "TypeScript", "React", "Vue",
    "Node.js", "SQL", "MySQL", "PostgreSQL", "Redis", "Linux", "Docker", "Kubernetes",
    "Git", "HTML", "CSS", "Spring", "Django", "FastAPI", "Flask", "Excel", "Tableau",
    "Power BI", "Axure", "Figma", "Sketch", "PRD", "Prompt", "RAG", "LangChain",
    "PyTorch", "TensorFlow", "大模型", "数据分析", "机器学习", "深度学习", "产品设计",
    "项目管理", "需求分析", "原型设计", "用户研究", "数据可视化", "AIGC", "LLM",
)
CITY_NAMES: tuple[str, ...] = (
    "北京", "上海", "深圳", "广州", "杭州", "成都", "南京", "武汉", "苏州", "西安",
    "厦门", "长沙", "重庆", "天津", "青岛", "郑州", "合肥", "宁波", "无锡", "珠海",
)
DEGREE_MAP: tuple[tuple[str, str], ...] = (
    ("博士", "博士"),
    ("硕士", "硕士"),
    ("研究生", "硕士"),
    ("本科", "本科"),
    ("学士", "本科"),
    ("大专", "大专"),
    ("专科", "大专"),
)
GENERIC_HEADINGS = {"个人简历", "简历", "求职简历", "基本信息", "个人信息", "简历内容"}


def _field(value: Any, evidence: str | None = None, confidence: float = 0.75) -> dict[str, Any]:
    if value is None or value == "":
        return {"value": None, "evidence": None, "confidence": 0}
    return {"value": value, "evidence": (evidence or "")[:200] or None, "confidence": confidence}


def _plain(line: str) -> str:
    return re.sub(r"^[#>*\-\s•\d.、]+", "", line).strip()


def _find_line(lines: list[str], pattern: str, flags: int = 0) -> tuple[re.Match[str] | None, str]:
    regex = re.compile(pattern, flags)
    for line in lines:
        match = regex.search(line)
        if match:
            return match, line.strip()
    return None, ""


def _extract_name(lines: list[str]) -> tuple[str | None, str]:
    match, line = _find_line(lines, r"姓名\s*[:：]\s*([\u4e00-\u9fa5A-Za-z· ]{2,30})")
    if match:
        return match.group(1).strip(), line
    for raw in lines[:6]:
        candidate = _plain(raw)
        if not candidate or candidate in GENERIC_HEADINGS:
            continue
        if re.fullmatch(r"[\u4e00-\u9fa5]{2,4}", candidate):
            return candidate, raw.strip()
        if re.fullmatch(r"[A-Za-z][A-Za-z .'-]{1,28}", candidate):
            return candidate.strip(), raw.strip()
    return None, ""


def _extract_section_items(lines: list[str], keywords: tuple[str, ...]) -> list[dict[str, Any]]:
    heading_pattern = re.compile(
        r"^(?:#{1,4}\s*)?[\u3000\s]*(工作经历|实习经历|工作经验|项目经历|项目经验|教育经历|教育背景|技能|专业技能|自我评价|个人总结|求职意向)[\u3000\s]*[:：]?$"
    )
    entries: list[dict[str, Any]] = []
    active = False
    for raw in lines:
        stripped = raw.strip()
        if not stripped:
            continue
        heading = heading_pattern.match(stripped)
        if heading:
            active = any(keyword in heading.group(1) for keyword in keywords)
            continue
        if not active:
            continue
        if stripped.startswith("#"):
            active = False
            continue
        text = _plain(stripped)
        if len(text) < 2:
            continue
        period_match = re.search(
            r"(\d{4}[./年-]\d{1,2}\s*(?:-|–|—|~|至)\s*(?:\d{4}[./年-]\d{1,2}|至今|今))",
            text,
        )
        period = period_match.group(1) if period_match else None
        head = text
        summary = ""
        for sep in ("｜", "|", "：", ":"):
            if sep in text:
                left, right = text.split(sep, 1)
                if len(left) <= 40:
                    head, summary = left.strip(), right.strip()
                break
        parts = re.split(r"\s{2,}|[·•|｜]", head)
        parts = [part.strip() for part in parts if part.strip()]
        company = parts[0] if parts else head
        role = parts[1] if len(parts) > 1 else None
        entries.append(
            {
                "company": company[:100] if company else None,
                "role": role,
                "period": period,
                "summary": (summary or text)[:300],
                "evidence": text[:300],
            }
        )
    return entries[:10]


def extract_structured_local(markdown_text: str) -> dict[str, Any]:
    """Deterministic, offline resume extraction. No LLM/API key required."""
    lines = [line.strip() for line in markdown_text.splitlines() if line.strip()]
    text = markdown_text

    phone_match = re.search(
        r"(?<!\d)(?:\+?86[-\s]?)?(1[3-9]\d[-\s]?\d{4}[-\s]?\d{4})(?!\d)", text
    )
    phone = normalize_phone(phone_match.group(1)) if phone_match else None
    phone_evidence = phone_match.group(0) if phone_match else ""

    email_match = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text)
    email = email_match.group(0) if email_match else None

    age_match, age_line = _find_line(lines, r"(?:年龄|Age)\s*[:：]?\s*(\d{1,2})")
    if not age_match:
        age_match, age_line = _find_line(lines, r"(?<!\d)(\d{1,2})\s*岁")
    age = int(age_match.group(1)) if age_match and 14 <= int(age_match.group(1)) <= 80 else None

    degree = None
    degree_line = ""
    for keyword, normalized in DEGREE_MAP:
        for line in lines:
            if keyword in line:
                degree = normalized
                degree_line = line.strip()
                break
        if degree:
            break

    name, name_line = _extract_name(lines)

    school_match = re.search(r"([\u4e00-\u9fa5A-Za-z·]{2,20}(?:大学|学院|学校))", text)
    school = school_match.group(1) if school_match else None
    school_line = next((line for line in lines if school and school in line), "")

    major_match, major_line = _find_line(lines, r"(?:专业\s*[:：]?\s*)([\u4e00-\u9fa5A-Za-z]{2,15})")
    if not major_match:
        major_match, major_line = _find_line(lines, r"([\u4e00-\u9fa5A-Za-z]{2,15})专业")
    major = major_match.group(1) if major_match else None

    city = None
    city_line = ""
    city_match, city_line = _find_line(
        lines, r"(?:期望城市|意向城市|所在城市|现居|城市)\s*[:：]?\s*([\u4e00-\u9fa5]{2,8})"
    )
    if city_match:
        city = city_match.group(1)
    else:
        for name_city in CITY_NAMES:
            if name_city in text:
                city = name_city
                city_line = next((line for line in lines if name_city in line), "")
                break

    availability_match, availability_line = _find_line(
        lines, r"((?:每周|可实习|到岗时间|实习时间|可到岗)[^\n。；;]{2,40})"
    )
    availability = availability_match.group(1).strip() if availability_match else None

    years_match, years_line = _find_line(
        lines,
        r"(?:工作年限|工作经验)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*年|(\d+(?:\.\d+)?)\s*年(?:以上)?(?:工作|相关|产品|研发|开发|实习)?经验",
    )
    years_value: float | None = None
    if years_match:
        raw_years = years_match.group(1) or years_match.group(2)
        try:
            candidate_years = float(raw_years)
            if 0 <= candidate_years <= 50:
                years_value = candidate_years
        except (TypeError, ValueError):
            years_value = None
    elif any(token in text for token in ("应届", "在校", "实习生")):
        years_value = 0.0
        years_line = next((line for line in lines if any(token in line for token in ("应届", "在校", "实习"))), "")

    skills: list[dict[str, Any]] = []
    seen_skills: set[str] = set()
    for keyword in SKILL_KEYWORDS:
        pattern = re.escape(keyword)
        if keyword.isascii():
            pattern = rf"(?<![A-Za-z]){pattern}(?![A-Za-z])"
        match = re.search(pattern, text, re.IGNORECASE)
        if match and keyword not in seen_skills:
            seen_skills.add(keyword)
            skills.append(_field(keyword, match.group(0), 0.8))
    # "技能" section tokens (Chinese/English words split by separators)
    skill_heading = re.compile(r"^(?:#{1,4}\s*)?(?:专业技能|技能|技术栈|核心技能)\s*[:：]?$")
    in_skills = False
    for raw in lines:
        stripped = raw.strip()
        if skill_heading.match(stripped):
            in_skills = True
            tail = re.sub(r"^.*?[:：]", "", stripped).strip()
            if tail and tail not in ("技能", "专业技能", "技术栈", "核心技能"):
                pass
            continue
        if in_skills:
            if stripped.startswith("#") and not stripped.startswith("###"):
                in_skills = False
                continue
            content = _plain(stripped)
            if re.match(r"^(教育|工作|实习|项目|自我|求职|基本)", content):
                in_skills = False
                continue
            for token in re.split(r"[,，、/|;；\s]+", content):
                token = token.strip("。.")
                if 1 < len(token) <= 20 and token not in seen_skills and len(skills) < 20:
                    seen_skills.add(token)
                    skills.append(_field(token, stripped[:120], 0.7))

    work_experiences = _extract_section_items(lines, ("工作经历", "实习经历", "工作经验"))
    projects = _extract_section_items(lines, ("项目经历", "项目经验"))
    summary_line = next(
        (line for line in lines if any(k in line for k in ("自我评价", "个人总结", "个人简介"))),
        lines[0] if lines else "",
    )
    summary = _plain(summary_line) if summary_line else ""
    if not summary and lines:
        summary = _plain(lines[0])[:80]

    data = {
        "name": _field(name, name_line, 0.85),
        "phone": _field(phone, phone_evidence, 0.98),
        "email": _field(email, email or "", 0.98),
        "age": _field(age, age_line, 0.8),
        "degree": _field(degree, degree_line, 0.85),
        "school": _field(school, school_line, 0.85),
        "major": _field(major, major_line, 0.8),
        "city": _field(city, city_line, 0.75),
        "availability": _field(availability, availability_line, 0.8),
        "years_experience": _field(years_value, years_line, 0.8),
        "skills": skills,
        "work_experiences": work_experiences,
        "projects": projects,
        "candidate_summary": _field(summary or "本地规则解析简历", summary or markdown_text[:120], 0.7),
    }
    return validate_llm_output(EnrichedResume, data, "简历结构化")


def extract_structured(markdown_text: str, chat_fn: Any | None = None) -> dict[str, Any]:
    """Extract an evidence-backed profile locally; optional chat_fn for AI mode."""
    if chat_fn is not None:
        raw = chat_fn(load_prompt("resume_extract"), markdown_text)
        return validate_llm_output(EnrichedResume, raw, "简历结构化")
    return extract_structured_local(markdown_text)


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
