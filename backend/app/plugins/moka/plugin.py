"""Moka plugin status. Real API access requires enterprise open-platform credentials."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session


def build_state(db: Session) -> dict[str, Any]:
    return {
        "enabled": False,
        "installed": False,
        "connected": False,
        "configured": False,
        "connector_status": "not_connected",
        "status": "not_connected",
        "meta": {},
        "stats": {"pending": 0, "synced": 0, "failed": 0},
        "primary_action": "none",
        "primary_label": "需企业授权",
        "primary_disabled": True,
        "last_error": "Moka 需要企业开放平台 AppKey/Secret 与接口文档，当前仅预留插件骨架，未接入真实 API。",
    }


def run_action(db: Session, action: str, payload: dict[str, Any]) -> dict[str, Any]:
    raise ValueError("Moka 插件尚未接入企业开放平台，暂不能执行同步")
