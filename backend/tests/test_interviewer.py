"""Tests for interview question generation."""

import pytest

from app.services import interviewer
from tests.conftest import load_golden


def test_generate_questions_validates_golden_response(monkeypatch: pytest.MonkeyPatch) -> None:
    golden = load_golden("questions.json")
    monkeypatch.setattr(interviewer, "chat_json", lambda _system, _user: golden)
    result = interviewer.generate_questions({"position": "p"}, {"name": "林小满"}, {"score": 8})
    assert len(result["highlight_questions"]) == 3
    assert len(result["risk_questions"]) == 3
    assert result["highlight_questions"][0]["focus"]


def test_generate_questions_requires_question_fields(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        interviewer,
        "chat_json",
        lambda _system, _user: {"highlight_questions": [{"focus": "missing question"}], "risk_questions": []},
    )
    with pytest.raises(RuntimeError, match="面试问题生成 返回数据校验失败"):
        interviewer.generate_questions({}, {}, {})
