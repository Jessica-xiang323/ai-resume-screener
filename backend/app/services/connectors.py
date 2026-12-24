"""Legacy connector summary derived from the plugin registry (settings page compatibility)."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.plugins.registry import list_plugins
from app.services.feishu import get_connector_state


def list_connectors(db: Session) -> list[dict[str, Any]]:
    """Return connector cards/state for the settings page."""
    state = get_connector_state(db)
    feishu_state = state.status if state else "not_configured"
    meta = (state.meta if state else {}) or {}
    plugins = {item["id"]: item for item in list_plugins(db)}

    connectors: list[dict[str, Any]] = [
        {
            "id": "feishu",
            "name": "飞书",
            "available": True,
            "status": feishu_state,
            "description": "通过官方 lark-cli 浏览器授权登录，一键创建多维表格并自动同步。",
            "base_token": meta.get("base_token"),
            "passed_table_id": meta.get("passed_table_id"),
            "talent_table_id": meta.get("talent_table_id"),
        }
    ]
    for plugin_id, name in (("moka", "Moka"), ("beisen", "北森")):
        plugin = plugins.get(plugin_id)
        connectors.append(
            {
                "id": plugin_id,
                "name": name,
                "available": plugin is not None,
                "status": (plugin or {}).get("connector_status") or "not_connected",
                "description": (plugin or {}).get(
                    "description", f"通过官方 MCP 服务（OAuth 授权）同步企业 {name} 的职位与候选人。"
                ),
            }
        )
    return connectors
