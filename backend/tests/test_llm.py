"""Tests for the OpenAI-compatible LLM wrapper."""

from types import SimpleNamespace
from typing import Any

import pytest
from openai.types.chat import ChatCompletion

from app.services import llm


def _completion(content: str) -> ChatCompletion:
    return ChatCompletion.model_validate(
        {
            "id": "test",
            "object": "chat.completion",
            "created": 0,
            "model": "test-model",
            "choices": [
                {
                    "index": 0,
                    "message": {"role": "assistant", "content": content},
                    "finish_reason": "stop",
                }
            ],
        }
    )


class _FakeCompletions:
    def __init__(self, outcomes: list[Any]) -> None:
        self._outcomes = outcomes
        self.calls = 0
        self.last_model: str | None = None

    def create(self, **kwargs: Any) -> Any:
        self.calls += 1
        self.last_model = kwargs.get("model")
        outcome = self._outcomes[min(self.calls - 1, len(self._outcomes) - 1)]
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


def _fake_client(outcomes: list[Any]) -> SimpleNamespace:
    completions = _FakeCompletions(outcomes)
    return SimpleNamespace(chat=SimpleNamespace(completions=completions))


def test_chat_json_parses_json_response(monkeypatch: pytest.MonkeyPatch) -> None:
    completions = _FakeCompletions([_completion('{"ok": true, "value": 3}')])
    fake = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    monkeypatch.setattr(llm, "get_client", lambda: fake)
    result = llm.chat_json("system", "user")
    assert result == {"ok": True, "value": 3}
    assert completions.calls == 1


def test_chat_json_retries_then_succeeds(monkeypatch: pytest.MonkeyPatch) -> None:
    completions = _FakeCompletions([_completion("not-json"), _completion('{"ok": true}')])
    fake = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    monkeypatch.setattr(llm, "get_client", lambda: fake)
    monkeypatch.setattr(llm.time, "sleep", lambda _seconds: None)
    monkeypatch.setattr(llm.settings, "llm_max_retries", 2)
    result = llm.chat_json("system", "user")
    assert result == {"ok": True}
    assert completions.calls == 2


def test_chat_json_raises_after_retries_exhausted(monkeypatch: pytest.MonkeyPatch) -> None:
    completions = _FakeCompletions([RuntimeError("network down")])
    fake = SimpleNamespace(chat=SimpleNamespace(completions=completions))
    monkeypatch.setattr(llm, "get_client", lambda: fake)
    monkeypatch.setattr(llm.time, "sleep", lambda _seconds: None)
    monkeypatch.setattr(llm.settings, "llm_max_retries", 2)
    with pytest.raises(RuntimeError, match="chat_json 调用失败"):
        llm.chat_json("system", "user")
    assert completions.calls == 3


def test_chat_json_uses_config_snapshot_model_and_base_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    completions = _FakeCompletions([_completion('{"ok": true}')])
    captured: dict[str, Any] = {}
    fake = SimpleNamespace(chat=SimpleNamespace(completions=completions))

    def fake_get_client(base_url: str | None = None, provider: str | None = None) -> Any:
        captured["base_url"] = base_url
        captured["provider"] = provider
        return fake

    monkeypatch.setattr(llm, "get_client", fake_get_client)
    result = llm.chat_json(
        "system",
        "user",
        llm_config={"provider": "deepseek", "model": "custom-model", "base_url": "https://example.test/v1"},
    )
    assert result == {"ok": True}
    assert captured == {"base_url": "https://example.test/v1", "provider": "deepseek"}
    assert completions.last_model == "custom-model"


def test_resolve_llm_api_key_is_provider_specific(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(llm.settings, "llm_api_key", None)
    monkeypatch.setattr(llm.settings, "deepseek_api_key", "deepseek-secret")
    monkeypatch.setattr(llm.settings, "zhipu_api_key", None)
    assert llm.settings.resolve_llm_api_key("deepseek") == "deepseek-secret"
    assert llm.settings.resolve_llm_api_key("zhipu") is None
    assert llm.settings.provider_api_key_status()["deepseek"] is True


def test_get_client_requires_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(llm, "_client", None)
    monkeypatch.setattr(llm.settings, "llm_api_key", None)
    monkeypatch.setattr(llm.settings, "zhipu_api_key", None)
    monkeypatch.setattr(llm.settings, "openai_api_key", None)
    with pytest.raises(RuntimeError, match="未检测到有效的 LLM API key"):
        llm.get_client()
