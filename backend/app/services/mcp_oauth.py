"""Remote MCP OAuth connectors (Moka / Beisen) using Streamable HTTP.

Implements OAuth 2.1 authorization-code + PKCE with dynamic client
registration, token refresh, and MCP ``initialize`` / ``tools/list`` calls.
Tokens are encrypted through :mod:`app.core.credentials`; only metadata and
expiry timestamps are stored in ``ConnectorState.meta``.
"""

from __future__ import annotations

import base64
import hashlib
import json
import secrets
import time
from typing import Any
from urllib.parse import urlencode

import httpx
from sqlalchemy.orm import Session

from app.core import credentials
from app.models import ConnectorState

SERVERS: dict[str, dict[str, Any]] = {
    "moka": {
        "name": "Moka",
        "resource": "https://mcp.mokahr.com/mcp",
        "auth_metadata": "https://mcp.mokahr.com/.well-known/oauth-authorization-server",
        "scopes": ["mcp:tools", "people:read"],
    },
    "beisen": {
        "name": "北森",
        "resource": "https://mcp.italent.cn/mcp",
        "auth_metadata": "https://authserver.italent.cn/.well-known/oauth-authorization-server",
        "scopes": ["mcp:tools", "mcp:resources"],
    },
}

MCP_PROTOCOL_VERSION = "2025-03-26"
TIMEOUT_SECONDS = 20.0


def supported(plugin_id: str) -> bool:
    return plugin_id in SERVERS


def _secret_key(plugin_id: str, name: str) -> str:
    return f"mcp:{plugin_id}:{name}"


def _public_base() -> str:
    from app.core.config import settings

    return (settings.public_base_url or "http://localhost:8000").rstrip("/")


def _http_get(url: str) -> httpx.Response:
    return httpx.get(url, timeout=TIMEOUT_SECONDS)


def _http_post(url: str, **kwargs: Any) -> httpx.Response:
    return httpx.post(url, timeout=TIMEOUT_SECONDS, **kwargs)


def _get_state(db: Session, plugin_id: str) -> ConnectorState:
    state = db.query(ConnectorState).filter_by(name=plugin_id).first()
    if state is None:
        state = ConnectorState(name=plugin_id, status="not_configured", meta={})
        db.add(state)
        db.flush()
    return state


def _auth_metadata(plugin_id: str) -> dict[str, Any]:
    config = SERVERS[plugin_id]
    response = _http_get(config["auth_metadata"])
    if response.status_code != 200:
        raise RuntimeError(f"{config['name']} OAuth 元数据获取失败: HTTP {response.status_code}")
    return response.json()


def _redirect_uri(plugin_id: str) -> str:
    return f"{_public_base()}/api/plugins/{plugin_id}/oauth/callback"


def is_connected(db: Session, plugin_id: str) -> bool:
    state = db.query(ConnectorState).filter_by(name=plugin_id).first()
    if state is None or state.status != "connected":
        return False
    return bool(credentials.get_secret(_secret_key(plugin_id, "access_token")))


def start_connect(db: Session, plugin_id: str) -> dict[str, Any]:
    if not supported(plugin_id):
        raise ValueError("该插件不支持 OAuth 连接")
    config = SERVERS[plugin_id]
    metadata = _auth_metadata(plugin_id)
    required = ("authorization_endpoint", "token_endpoint")
    if any(not metadata.get(key) for key in required):
        raise RuntimeError(f"{config['name']} OAuth 元数据缺少必要端点")

    state = _get_state(db, plugin_id)
    meta = dict(state.meta or {})
    client_id = meta.get("client_id")
    if not client_id:
        registration_endpoint = metadata.get("registration_endpoint")
        if not registration_endpoint:
            raise RuntimeError(f"{config['name']} 未提供动态客户端注册端点")
        redirect_uri = _redirect_uri(plugin_id)
        payload = {
            "client_name": "AI Resume Screener",
            "redirect_uris": [redirect_uri],
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
            "token_endpoint_auth_method": "none",
            "scope": " ".join(config["scopes"]),
        }
        response = _http_post(registration_endpoint, json=payload)
        if response.status_code not in (200, 201):
            raise RuntimeError(
                f"{config['name']} 客户端注册失败: HTTP {response.status_code} {response.text[:200]}"
            )
        registered = response.json()
        client_id = registered.get("client_id")
        if not client_id:
            raise RuntimeError(f"{config['name']} 客户端注册未返回 client_id")
        client_secret = registered.get("client_secret")
        if client_secret:
            credentials.set_secret(_secret_key(plugin_id, "client_secret"), client_secret)

    verifier = secrets.token_urlsafe(64)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest())
        .rstrip(b"=")
        .decode("ascii")
    )
    state_token = secrets.token_urlsafe(32)
    credentials.set_secret(_secret_key(plugin_id, "pkce"), verifier)

    redirect_uri = _redirect_uri(plugin_id)
    params = {
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": " ".join(config["scopes"]),
        "state": state_token,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "resource": config["resource"],
    }
    authorize_url = f"{metadata['authorization_endpoint']}?{urlencode(params)}"
    state.status = "authorizing"
    state.meta = {
        **meta,
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "token_endpoint": metadata["token_endpoint"],
        "resource": config["resource"],
        "pending_state": state_token,
    }
    db.commit()
    return {"url": authorize_url, "output": ""}


def handle_callback(
    db: Session, plugin_id: str, code: str, state_token: str
) -> dict[str, Any]:
    if not supported(plugin_id):
        raise ValueError("该插件不支持 OAuth 连接")
    state = db.query(ConnectorState).filter_by(name=plugin_id).first()
    if state is None:
        raise ValueError("未发起授权流程")
    meta = dict(state.meta or {})
    if not code or not state_token or meta.get("pending_state") != state_token:
        raise ValueError("授权回调状态无效或已过期")
    config = SERVERS[plugin_id]
    verifier = credentials.get_secret(_secret_key(plugin_id, "pkce"))
    client_secret = credentials.get_secret(_secret_key(plugin_id, "client_secret"))
    if not verifier:
        raise ValueError("缺少 PKCE 校验信息，请重新发起授权")
    data = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": meta.get("redirect_uri") or _redirect_uri(plugin_id),
        "client_id": meta.get("client_id"),
        "code_verifier": verifier,
        "resource": meta.get("resource") or config["resource"],
    }
    if client_secret:
        data["client_secret"] = client_secret
    response = _http_post(meta.get("token_endpoint") or "", data=data)
    if response.status_code >= 400:
        raise RuntimeError(
            f"{config['name']} 换取令牌失败: HTTP {response.status_code} {response.text[:200]}"
        )
    token = response.json()
    access_token = token.get("access_token")
    if not access_token:
        raise RuntimeError(f"{config['name']} 未返回 access_token")
    credentials.set_secret(_secret_key(plugin_id, "access_token"), str(access_token))
    if token.get("refresh_token"):
        credentials.set_secret(_secret_key(plugin_id, "refresh_token"), str(token["refresh_token"]))
    credentials.delete_secret(_secret_key(plugin_id, "pkce"))

    expires_at = time.time() + float(token.get("expires_in") or 3600)
    new_meta = {key: value for key, value in meta.items() if key != "pending_state"}
    new_meta.update(
        {
            "expires_at": expires_at,
            "scope": token.get("scope") or " ".join(config["scopes"]),
            "resource": config["resource"],
        }
    )
    state.status = "connected"
    state.meta = new_meta
    db.commit()
    return {"ok": True, "plugin": plugin_id, "connected": True}


def get_access_token(db: Session, plugin_id: str) -> str | None:
    access_token = credentials.get_secret(_secret_key(plugin_id, "access_token"))
    if not access_token:
        return None
    state = db.query(ConnectorState).filter_by(name=plugin_id).first()
    meta = dict(state.meta or {}) if state else {}
    expires_at = float(meta.get("expires_at") or 0)
    if expires_at and time.time() < expires_at - 30:
        return access_token
    refresh_token = credentials.get_secret(_secret_key(plugin_id, "refresh_token"))
    token_endpoint = meta.get("token_endpoint")
    if not refresh_token or not token_endpoint:
        return access_token
    data: dict[str, Any] = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": meta.get("client_id"),
    }
    client_secret = credentials.get_secret(_secret_key(plugin_id, "client_secret"))
    if client_secret:
        data["client_secret"] = client_secret
    try:
        response = _http_post(token_endpoint, data=data)
        if response.status_code >= 400:
            return access_token
        token = response.json()
    except Exception:
        return access_token
    refreshed = token.get("access_token")
    if not refreshed:
        return access_token
    credentials.set_secret(_secret_key(plugin_id, "access_token"), str(refreshed))
    if token.get("refresh_token"):
        credentials.set_secret(_secret_key(plugin_id, "refresh_token"), str(token["refresh_token"]))
    if state is not None:
        meta["expires_at"] = time.time() + float(token.get("expires_in") or 3600)
        state.meta = meta
        db.commit()
    return str(refreshed)


def _parse_mcp_response(response: httpx.Response) -> dict[str, Any]:
    content_type = response.headers.get("content-type", "")
    if "text/event-stream" in content_type:
        found: dict[str, Any] | None = None
        for line in response.text.splitlines():
            if not line.startswith("data:"):
                continue
            data = line[5:].strip()
            if not data:
                continue
            try:
                message = json.loads(data)
            except json.JSONDecodeError:
                continue
            if isinstance(message, dict) and ("result" in message or "error" in message):
                found = message
        if found is None:
            raise RuntimeError("MCP 返回了无法解析的 SSE 响应")
        return found
    return response.json()


def list_tools(db: Session, plugin_id: str) -> list[str]:
    if not supported(plugin_id):
        raise ValueError("不支持的插件")
    config = SERVERS[plugin_id]
    token = get_access_token(db, plugin_id)
    if not token:
        raise ValueError(f"{config['name']} 尚未授权，请先连接")
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    initialize = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": MCP_PROTOCOL_VERSION,
            "capabilities": {},
            "clientInfo": {"name": "ai-resume-screener", "version": "0.1.0"},
        },
    }
    response = _http_post(config["resource"], headers=headers, json=initialize)
    if response.status_code in (401, 403):
        raise ValueError(f"{config['name']} 授权已失效，请重新连接")
    if response.status_code >= 400:
        raise RuntimeError(f"{config['name']} MCP 初始化失败: HTTP {response.status_code}")
    parsed = _parse_mcp_response(response)
    if "error" in parsed:
        raise RuntimeError(f"{config['name']} MCP 初始化错误: {parsed['error']}")
    session_id = response.headers.get("mcp-session-id")
    if session_id:
        headers["Mcp-Session-Id"] = session_id
    try:
        _http_post(
            config["resource"],
            headers=headers,
            json={"jsonrpc": "2.0", "method": "notifications/initialized"},
        )
    except Exception:
        pass
    tools_response = _http_post(
        config["resource"],
        headers=headers,
        json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
    )
    if tools_response.status_code in (401, 403):
        raise ValueError(f"{config['name']} 授权已失效，请重新连接")
    if tools_response.status_code >= 400:
        raise RuntimeError(f"{config['name']} MCP 工具列表失败: HTTP {tools_response.status_code}")
    tools_payload = _parse_mcp_response(tools_response)
    if "error" in tools_payload:
        raise RuntimeError(f"{config['name']} MCP 工具列表错误: {tools_payload['error']}")
    tools = (tools_payload.get("result") or {}).get("tools") or []
    return [
        str(tool.get("name"))
        for tool in tools
        if isinstance(tool, dict) and tool.get("name")
    ]
