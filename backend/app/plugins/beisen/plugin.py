"""Beisen plugin backed by the official remote MCP server with OAuth."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.plugins import mcp_plugin
from app.services import mcp_oauth

PLUGIN_ID = "beisen"
DISPLAY_NAME = "北森"


def build_state(db: Session) -> dict[str, Any]:
    return mcp_plugin.build_state(db, PLUGIN_ID, DISPLAY_NAME)


def run_action(db: Session, action: str, payload: dict[str, Any]) -> dict[str, Any]:
    return mcp_plugin.run_action(db, PLUGIN_ID, DISPLAY_NAME, action, payload)


def handle_callback(db: Session, code: str, state: str) -> dict[str, Any]:
    return mcp_oauth.handle_callback(db, PLUGIN_ID, code, state)
