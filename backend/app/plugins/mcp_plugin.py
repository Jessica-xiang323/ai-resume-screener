"""Shared runtime for remote MCP OAuth plugins (Moka / Beisen)."""

from __future__ import annotations

import time
from typing import Any

from sqlalchemy.orm import Session

from app.services import mcp_oauth, mcp_sync

META_KEYS = (
    "tool_count",
    "scope",
    "resource",
    "last_checked_at",
    "last_sync_at",
    "last_sync_jobs",
    "last_sync_candidates",
)


def build_state(db: Session, plugin_id: str, display_name: str) -> dict[str, Any]:
    connected = mcp_oauth.is_connected(db, plugin_id)
    state = mcp_oauth._get_state(db, plugin_id)
    meta = state.meta or {}
    tool_count = int(meta.get("tool_count") or 0)
    return {
        "enabled": True,
        "installed": True,
        "connected": connected,
        "configured": connected,
        "connector_status": "connected" if connected else ("authorizing" if state.status == "authorizing" else "not_connected"),
        "status": state.status,
        "meta": {key: meta[key] for key in META_KEYS if key in meta},
        "stats": {"pending": 0, "synced": 0, "failed": 0},
        "primary_action": "sync" if connected else "connect",
        "primary_label": "同步职位与候选人" if connected else f"连接{display_name}",
        "primary_disabled": False,
        "secondary_action": "connect" if connected else None,
        "secondary_label": "重新授权" if connected else None,
        "last_error": meta.get("last_error") if connected else None,
        "tool_count": tool_count,
    }


def _record_error(db: Session, plugin_id: str, exc: Exception) -> None:
    state = mcp_oauth._get_state(db, plugin_id)
    meta = dict(state.meta or {})
    meta["last_error"] = str(exc)[:300]
    state.meta = meta
    db.commit()


def run_action(
    db: Session, plugin_id: str, display_name: str, action: str, payload: dict[str, Any]
) -> dict[str, Any]:
    state = mcp_oauth._get_state(db, plugin_id)
    if action == "connect":
        return mcp_oauth.start_connect(db, plugin_id)
    if action == "check":
        try:
            tools = mcp_oauth.list_tools(db, plugin_id)
        except Exception as exc:
            _record_error(db, plugin_id, exc)
            raise
        meta = dict(state.meta or {})
        meta["tool_count"] = len(tools)
        meta["last_checked_at"] = time.time()
        meta.pop("last_error", None)
        state.meta = meta
        db.commit()
        return {"connected": True, "tool_count": len(tools), "tools": tools[:20]}
    if action == "sync":
        try:
            result = mcp_sync.sync_plugin_data(db, plugin_id)
        except Exception as exc:
            _record_error(db, plugin_id, exc)
            raise
        meta = dict(state.meta or {})
        meta["tool_count"] = result.get("tool_count") or meta.get("tool_count") or 0
        meta["last_sync_at"] = time.time()
        meta["last_sync_jobs"] = int(result.get("jobs_created") or 0) + int(result.get("jobs_updated") or 0)
        meta["last_sync_candidates"] = int(result.get("candidates_created") or 0)
        meta.pop("last_error", None)
        state.meta = meta
        db.commit()
        return result
    raise ValueError(f"不支持的{display_name}插件动作: {action}")
