"""Connector registry and ATS adapter placeholders (Moka / BeiSen / talent pool)."""

from __future__ import annotations

from typing import Any, Protocol

from sqlalchemy.orm import Session

from app.services.feishu import get_connector_state


class AtsAdapter(Protocol):
    """Contract for future ATS integrations."""

    name: str

    def connect(self) -> None: ...

    def push_candidate(self, payload: dict[str, Any]) -> dict[str, Any]: ...


class UnavailableAdapter:
    """Placeholder adapter that fails explicitly until credentials/vendor access exist."""

    def __init__(self, name: str) -> None:
        self.name = name

    def connect(self) -> None:
        raise NotImplementedError(f"{self.name} 首期未接入，需要企业开放平台授权")

    def push_candidate(self, payload: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError(f"{self.name} 首期未接入，暂不能写入候选人")


def list_connectors(db: Session) -> list[dict[str, Any]]:
    """Return connector cards/state for the settings page."""
    state = get_connector_state(db)
    feishu_state = state.status if state else "not_configured"
    meta = (state.meta if state else {}) or {}
    return [
        {
            "id": "feishu",
            "name": "飞书",
            "available": True,
            "status": feishu_state,
            "description": "通过官方 lark-cli 浏览器授权登录，一键创建多维表格并自动同步。",
            "icon_cdn": "https://www.feishu.cn/favicon.ico",
            "icon_local": "/icons/connectors/feishu.ico",
            "base_token": meta.get("base_token"),
            "passed_table_id": meta.get("passed_table_id"),
            "talent_table_id": meta.get("talent_table_id"),
        },
        {
            "id": "moka",
            "name": "Moka",
            "available": False,
            "status": "not_connected",
            "description": "需企业开放平台/ISV 授权；首期仅预留适配器骨架与界面占位。",
            "icon_cdn": "https://www.mokahr.com/favicon.ico",
            "icon_local": "/icons/connectors/moka.ico",
        },
        {
            "id": "beisen",
            "name": "北森",
            "available": False,
            "status": "not_connected",
            "description": "需企业开放平台授权；首期仅预留适配器骨架与界面占位。",
            "icon_cdn": "https://www.beisen.com/favicon.ico",
            "icon_local": "/icons/connectors/beisen.ico",
        },
        {
            "id": "talent_pool_external",
            "name": "公司人才库",
            "available": False,
            "status": "not_connected",
            "description": "外部人才库接口待接入；内部人才池已在本系统内实现。",
            "icon_cdn": "",
            "icon_local": "",
        },
    ]
