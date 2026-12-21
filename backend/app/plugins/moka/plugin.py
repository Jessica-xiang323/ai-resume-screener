"""Moka plugin backed by the official remote MCP server with OAuth."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.services import mcp_oauth

PLUGIN_ID = "moka"


def build_state(db: Session) -> dict[str, Any]:
    connected = mcp_oauth.is_connected(db, PLUGIN_ID)
    state = mcp_oauth._get_state(db, PLUGIN_ID)
    meta = state.meta or {}
    tool_count = int(meta.get("tool_count") or 0)
    return {
        "enabled": True,
        "installed": True,
        "connected": connected,
        "configured": connected,
        "connector_status": "connected" if connected else ("authorizing" if state.status == "authorizing" else "not_connected"),
        "status": state.status,
        "meta": {
            key: value
            for key, value in meta.items()
            if key in ("tool_count", "scope", "resource", "last_checked_at")
        },
        "stats": {"pending": 0, "synced": 0, "failed": 0},
        "primary_action": "check" if connected else "connect",
        "primary_label": "检查连接" if connected else "连接 Moka",
        "primary_disabled": False,
        "secondary_action": "connect" if connected else None,
        "secondary_label": "重新授权" if connected else None,
        "last_error": state.meta.get("last_error") if connected else None,
        "tool_count": tool_count,
    }


def run_action(db: Session, action: str, payload: dict[str, Any]) -> dict[str, Any]:
    if action == "connect":
        return mcp_oauth.start_connect(db, PLUGIN_ID)
    if action == "check":
        try:
            tools = mcp_oauth.list_tools(db, PLUGIN_ID)
        except Exception as exc:
            state = mcp_oauth._get_state(db, PLUGIN_ID)
            meta = dict(state.meta or {})
            meta["last_error"] = str(exc)[:300]
            state.meta = meta
            db.commit()
            raise
        state = mcp_oauth._get_state(db, PLUGIN_ID)
        meta = dict(state.meta or {})
        meta["tool_count"] = len(tools)
        meta["last_checked_at"] = mcp_oauth.time.time()
        meta.pop("last_error", None)
        state.meta = meta
        db.commit()
        return {"connected": True, "tool_count": len(tools), "tools": tools[:20]}
    raise ValueError(f"不支持的 Moka 插件动作: {action}")


def handle_callback(db: Session, code: str, state: str) -> dict[str, Any]:
    return mcp_oauth.handle_callback(db, PLUGIN_ID, code, state)
