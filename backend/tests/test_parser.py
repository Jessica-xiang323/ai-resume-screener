"""Tests for resume text reading and structured parsing."""

from pathlib import Path

import pytest

from app.services import parser
from tests.conftest import load_golden


def test_read_resume_text_from_txt_path(sample_resume_text: str) -> None:
    text = parser.read_resume_text(Path(__file__).parent / "fixtures" / "sample_resume.txt")
    assert text == sample_resume_text
    assert "林小满" in text


def test_read_resume_text_from_pdf_path(sample_resume_pdf_path: Path) -> None:
    text = parser.read_resume_text(sample_resume_pdf_path)
    assert "林小满" in text


def test_read_resume_text_rejects_unsupported_suffix(tmp_path: Path) -> None:
    bad = tmp_path / "resume.md"
    bad.write_text("# resume", encoding="utf-8")
    with pytest.raises(ValueError, match="不支持的简历格式"):
        parser.read_resume_text(bad)


def test_parse_resume_validates_golden_response(
    monkeypatch: pytest.MonkeyPatch, sample_resume_text: str
) -> None:
    golden = load_golden("resume_parse.json")
    monkeypatch.setattr(parser, "chat_json", lambda _system, _user: golden)
    result = parser.parse_resume(sample_resume_text)
    assert result["name"] == "林小满"
    assert result["education"]["degree"] == "本科"
    assert len(result["internships"]) == 1
    assert "Python" in result["skills"]


def test_parse_resume_rejects_invalid_shape(
    monkeypatch: pytest.MonkeyPatch, sample_resume_text: str
) -> None:
    monkeypatch.setattr(
        parser, "chat_json", lambda _system, _user: {"name": "x", "skills": "not-a-list"}
    )
    with pytest.raises(RuntimeError, match="简历解析 返回数据校验失败"):
        parser.parse_resume(sample_resume_text)
