"""Real-HTTP integration test: OpenAI SDK against a local compatible server.

No external credentials or network are used; this exercises the actual OpenAI
client request/response path (headers, model override, JSON parsing, retries).
"""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import pytest

from app.services import llm


class _Handler(BaseHTTPRequestHandler):
    captured: list[dict[str, Any]] = []

    def do_POST(self) -> None:  # noqa: N802
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length).decode("utf-8"))
        _Handler.captured.append(
            {"path": self.path, "auth": self.headers.get("Authorization"), "body": body}
        )
        payload = {
            "id": "chatcmpl-local",
            "object": "chat.completion",
            "created": 0,
            "model": body.get("model", "test"),
            "choices": [
                {
                    "index": 0,
                    "message": {"role": "assistant", "content": '{"ok": true, "source": "local"}'},
                    "finish_reason": "stop",
                }
            ],
        }
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *_args: Any) -> None:
        return


@pytest.fixture
def local_openai_server():
    _Handler.captured = []
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}/v1"
    finally:
        server.shutdown()
        server.server_close()
        llm.reset_client()


def test_chat_json_through_real_openai_sdk_http(
    monkeypatch: pytest.MonkeyPatch, local_openai_server: str
) -> None:
    monkeypatch.setattr(llm.settings, "llm_api_key", "test-key")
    monkeypatch.setattr(llm.settings, "llm_base_url", local_openai_server)
    monkeypatch.setattr(llm.settings, "llm_model", "default-model")
    monkeypatch.setattr(llm.settings, "llm_max_retries", 0)
    llm.reset_client()

    result = llm.chat_json(
        "system prompt",
        "user prompt",
        llm_config={"model": "custom-model", "base_url": local_openai_server},
    )
    assert result == {"ok": True, "source": "local"}
    assert _Handler.captured, "local OpenAI-compatible server was not called"
    call = _Handler.captured[0]
    assert call["path"] == "/v1/chat/completions"
    assert call["auth"] == "Bearer test-key"
    assert call["body"]["model"] == "custom-model"
    assert call["body"]["response_format"] == {"type": "json_object"}
    assert call["body"]["messages"][0]["role"] == "system"
