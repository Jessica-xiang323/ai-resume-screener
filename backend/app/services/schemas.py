"""Pydantic schemas for structured LLM outputs (Phase 0 baseline).

Phase 1+ extends these with evidence/confidence fields and config-driven
tag/matching schemas.
"""

from typing import Any, TypeVar

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

ModelT = TypeVar("ModelT", bound=BaseModel)


class Education(BaseModel):
    """Structured education information extracted from a resume."""

    model_config = ConfigDict(extra="ignore")

    school: str | None = None
    major: str | None = None
    degree: str | None = None
    period: str | None = None


class Internship(BaseModel):
    """Structured internship/work experience entry."""

    model_config = ConfigDict(extra="ignore")

    company: str | None = None
    role: str | None = None
    period: str | None = None
    summary: str | None = None


class ResumeParse(BaseModel):
    """Result of parsing a resume into structured JSON."""

    model_config = ConfigDict(extra="ignore")

    name: str | None = None
    phone: str | None = None
    education: Education | None = None
    internships: list[Internship] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    highlights: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)


class JDParse(BaseModel):
    """Result of parsing a job description into structured requirements."""

    model_config = ConfigDict(extra="ignore")

    position: str | None = None
    must_have: list[str] = Field(default_factory=list)
    core_requirements: list[str] = Field(default_factory=list)
    bonus: list[str] = Field(default_factory=list)
    responsibilities: list[str] = Field(default_factory=list)


class MatchResult(BaseModel):
    """Result of matching a resume against a job description."""

    model_config = ConfigDict(extra="ignore")

    score: int = Field(ge=1, le=10)
    matched: list[str] = Field(default_factory=list)
    unmatched: list[str] = Field(default_factory=list)
    summary: str = ""


class QuestionItem(BaseModel):
    """One interview question with its verification focus."""

    model_config = ConfigDict(extra="ignore")

    question: str
    focus: str = ""


class InterviewQuestions(BaseModel):
    """Generated follow-up interview questions."""

    model_config = ConfigDict(extra="ignore")

    highlight_questions: list[QuestionItem] = Field(default_factory=list)
    risk_questions: list[QuestionItem] = Field(default_factory=list)


def validate_llm_output(model: type[ModelT], data: dict[str, Any], label: str) -> dict[str, Any]:
    """Validate a raw LLM JSON dict against a schema and return a plain dict."""
    try:
        validated = model.model_validate(data)
    except ValidationError as exc:
        raise RuntimeError(f"{label} 返回数据校验失败: {exc}") from exc
    return validated.model_dump()


class EvidenceField(BaseModel):
    """A value backed by an evidence quote and confidence score."""

    model_config = ConfigDict(extra="ignore")

    value: Any = None
    evidence: str | None = None
    confidence: float | None = Field(default=None, ge=0, le=1)

    @model_validator(mode="before")
    @classmethod
    def _coerce_scalar(cls, data: Any) -> Any:
        if isinstance(data, dict):
            return data
        return {"value": data}


class ExperienceEntry(BaseModel):
    model_config = ConfigDict(extra="ignore")

    company: str | None = None
    role: str | None = None
    period: str | None = None
    summary: str | None = None
    evidence: str | None = None


class EnrichedResume(BaseModel):
    """Phase 1 evidence-backed resume profile."""

    model_config = ConfigDict(extra="ignore")

    name: EvidenceField = Field(default_factory=EvidenceField)
    phone: EvidenceField = Field(default_factory=EvidenceField)
    email: EvidenceField = Field(default_factory=EvidenceField)
    age: EvidenceField = Field(default_factory=EvidenceField)
    degree: EvidenceField = Field(default_factory=EvidenceField)
    school: EvidenceField = Field(default_factory=EvidenceField)
    major: EvidenceField = Field(default_factory=EvidenceField)
    city: EvidenceField = Field(default_factory=EvidenceField)
    availability: EvidenceField = Field(default_factory=EvidenceField)
    years_experience: EvidenceField = Field(default_factory=EvidenceField)
    skills: list[EvidenceField] = Field(default_factory=list)
    work_experiences: list[ExperienceEntry] = Field(default_factory=list)
    projects: list[ExperienceEntry] = Field(default_factory=list)
    candidate_summary: EvidenceField = Field(default_factory=EvidenceField)


class DimensionScore(BaseModel):
    model_config = ConfigDict(extra="ignore")

    key: str
    score: float = Field(ge=1, le=5)
    evidence: str = ""
    confidence: float | None = Field(default=None, ge=0, le=1)
    reason: str = ""


class DimensionEvaluation(BaseModel):
    model_config = ConfigDict(extra="ignore")

    dimensions: list[DimensionScore] = Field(default_factory=list)
    summary: str = ""


class TagAssignment(BaseModel):
    model_config = ConfigDict(extra="ignore")

    dimension: str
    value: str
    confidence: float | None = Field(default=None, ge=0, le=1)
    evidence: str = ""


class TagEvaluation(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tags: list[TagAssignment] = Field(default_factory=list)
    notes: str = ""
