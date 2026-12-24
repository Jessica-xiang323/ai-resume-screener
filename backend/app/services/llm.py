"""OpenAI-compatible LLM client wrapper.

Phase 0 ports the existing Zhipu GLM wrapper into the backend, reading settings
from ``app.core.config``. Only the OpenAI SDK is used; provider/model/base_url
become settings-page configurable in Phase 2.
"""

import json
import time
from typing import Any

from openai import OpenAI
from openai.types.chat import ChatCompletion

from app.core.config import settings

_client: OpenAI | None = None
_clients: dict[tuple[str, str], OpenAI] = {}


def reset_client() -> None:
    """Clear the cached OpenAI clients (used by tests and config changes)."""
    global _client
    _client = None
    _clients.clear()


def _extract_text(resp: Any) -> str:
    """Extract assistant text from an OpenAI response with a defensive check."""
    if not isinstance(resp, ChatCompletion):
        raise RuntimeError(
            f"API 返回了非预期类型 {type(resp).__name__}，请检查 llm_base_url 是否为 OpenAI 兼容接口地址"
        )
    content = resp.choices[0].message.content
    if not content:
        raise RuntimeError("LLM 返回了空内容")
    return content


def _build_client(base_url: str, provider: str | None = None) -> OpenAI:
    api_key = settings.resolve_llm_api_key(provider)
    if not api_key:
        suffix = f"（{provider}）" if provider else ""
        raise RuntimeError(
            f"未检测到有效的 LLM API key{suffix}，请在设置页填写 API Key，或在 .env 中配置后重新上传"
        )
    return OpenAI(api_key=api_key, base_url=base_url)


def get_client(base_url: str | None = None, provider: str | None = None) -> OpenAI:
    """Return a cached OpenAI client for the given base URL and provider."""
    global _client
    url = (base_url or settings.llm_base_url).strip() or settings.llm_base_url
    if not base_url and provider is None:
        if _client is None:
            _client = _build_client(url)
        return _client
    key = (url, (provider or "").strip().lower())
    if key not in _clients:
        _clients[key] = _build_client(url, provider)
    return _clients[key]


def chat_json(
    system_prompt: str,
    user_content: str,
    llm_config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Call the model in JSON mode and parse the reply into a dict.

    ``llm_config`` comes from the published/run config snapshot (model, base_url);
    the API key is always read server-side from settings/environment.
    """
    config = llm_config or {}
    base_url = str(config.get("base_url") or "").strip() or None
    model = str(config.get("model") or settings.llm_model)
    provider = str(config.get("provider") or "").strip() or None
    if provider:
        client = get_client(base_url, provider)
    else:
        client = get_client(base_url) if base_url else get_client()
    last_error: Exception | None = None

    for attempt in range(settings.llm_max_retries + 1):
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content},
                ],
                response_format={"type": "json_object"},
                temperature=0.2,
            )
            parsed = json.loads(_extract_text(resp))
            if not isinstance(parsed, dict):
                raise ValueError("LLM 返回的 JSON 顶层必须是对象")
            return parsed
        except Exception as exc:  # network, rate-limit, JSON parse errors -> retry
            last_error = exc
            if attempt < settings.llm_max_retries:
                time.sleep(settings.llm_retry_interval)

    raise RuntimeError(
        f"chat_json 调用失败（已重试 {settings.llm_max_retries} 次）: {last_error}"
    )


def estimate_tokens(text: str) -> int:
    """Heuristic token estimate: one per CJK character, ~4 Latin chars per token."""
    cjk = sum(1 for ch in text if ord(ch) >= 0x2E80)
    other = max(0, len(text) - cjk)
    return max(1, cjk + (other + 3) // 4)


def chat_text_with_usage(
    messages: list[dict[str, str]],
    llm_config: dict[str, Any] | None = None,
    temperature: float = 0.4,
) -> tuple[str, dict[str, int]]:
    """Call the configured chat model; return assistant text and token usage."""
    config = llm_config or {}
    base_url = str(config.get("base_url") or "").strip() or None
    model = str(config.get("model") or settings.llm_model)
    provider = str(config.get("provider") or "").strip() or None
    if provider:
        client = get_client(base_url, provider)
    else:
        client = get_client(base_url) if base_url else get_client()
    last_error: Exception | None = None
    for attempt in range(settings.llm_max_retries + 1):
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=messages,
                temperature=temperature,
            )
            usage: dict[str, int] = {}
            raw_usage = getattr(resp, "usage", None)
            if raw_usage is not None:
                for key in ("prompt_tokens", "completion_tokens", "total_tokens"):
                    value = getattr(raw_usage, key, None)
                    if isinstance(value, int):
                        usage[key] = value
            return _extract_text(resp).strip(), usage
        except Exception as exc:
            last_error = exc
            if attempt < settings.llm_max_retries:
                time.sleep(settings.llm_retry_interval)
    raise RuntimeError(
        f"模型调用失败（已重试 {settings.llm_max_retries} 次）: {last_error}"
    )


def chat_text(
    messages: list[dict[str, str]],
    llm_config: dict[str, Any] | None = None,
    temperature: float = 0.4,
) -> str:
    """Call the configured chat model and return plain assistant text."""
    reply, _usage = chat_text_with_usage(messages, llm_config=llm_config, temperature=temperature)
    return reply
