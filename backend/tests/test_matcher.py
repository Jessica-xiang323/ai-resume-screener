"""Tests for JD parsing and resume matching."""

import pytest

from app.services import matcher
from tests.conftest import load_golden


def test_parse_jd_validates_golden_response(
    monkeypatch: pytest.MonkeyPatch, sample_jd_text: str
) -> None:
    golden = load_golden("jd_parse.json")
    monkeypatch.setattr(matcher, "chat_json", lambda _system, _user: golden)
    result = matcher.parse_jd(sample_jd_text)
    assert result["position"] == "AI 产品经理实习生"
    assert len(result["must_have"]) == 3
    assert len(result["responsibilities"]) == 2


def test_match_returns_validated_score(monkeypatch: pytest.MonkeyPatch) -> None:
    golden = load_golden("match.json")
    monkeypatch.setattr(matcher, "chat_json", lambda _system, _user: golden)
    result = matcher.match({"position": "p"}, {"name": "林小满"})
    assert result["score"] == 8
    assert result["matched"]
    assert result["summary"]


def test_match_rejects_out_of_range_score(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        matcher,
        "chat_json",
        lambda _system, _user: {"score": 11, "matched": [], "unmatched": [], "summary": ""},
    )
    with pytest.raises(RuntimeError, match="人岗匹配 返回数据校验失败"):
        matcher.match({"position": "p"}, {"name": "x"})
