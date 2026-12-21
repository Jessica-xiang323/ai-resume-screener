"""Feishu plugin runtime packaged behind the generic plugin registry."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.models import SyncOutbox
from app.services import config_store, feishu

META_KEYS = ("base_name", "base_token", "passed_table_id", "talent_table_id")


def _feishu_enabled(db: Session) -> bool:
    published = config_store.ensure_seed(db)
    return bool((published.data.get("data_sources") or {}).get("feishu", True))


def build_state(db: Session) -> dict[str, Any]:
    """Collect connector status, outbox counts, and the single next action."""
    installed_status = feishu.get_status()
    connector = feishu.get_connector_state(db)
    raw_meta = (connector.meta if connector else None) or {}
    meta = {key: raw_meta.get(key) for key in META_KEYS if raw_meta.get(key)}
    configured = bool(
        meta.get("base_token")
        and meta.get("passed_table_id")
        and meta.get("talent_table_id")
    )
    enabled = _feishu_enabled(db)
    rows = db.query(SyncOutbox).all()
    synced = sum(1 for row in rows if row.status == "synced")
    failed = sum(1 for row in rows if row.status == "failed")
    pending = sum(1 for row in rows if row.status in ("pending", "failed"))
    last_error = next(
        (row.last_error for row in reversed(rows) if row.status == "failed" and row.last_error),
        None,
    )

    installed = bool(installed_status.get("installed"))
    connected = bool(installed_status.get("connected"))
    if not enabled:
        action, label, disabled = "none", "飞书同步已关闭", True
    elif not installed:
        action, label, disabled = "none", "未安装 lark-cli", True
    elif not connected:
        action, label, disabled = "connect", "连接飞书", False
    elif not configured:
        action, label, disabled = "create_table", "创建同步表格", False
    elif pending > 0:
        action, label, disabled = "sync", "同步到飞书", False
    else:
        action, label, disabled = "check", "检查连接", False

    return {
        "enabled": enabled,
        "installed": installed,
        "connected": connected,
        "configured": configured,
        "connector_status": connector.status if connector else "not_configured",
        "status": connector.status if enabled and connector else ("disabled" if not enabled else "not_configured"),
        "meta": meta,
        "stats": {"pending": pending, "synced": synced, "failed": failed},
        "primary_action": action,
        "primary_label": label,
        "primary_disabled": disabled,
        "secondary_action": "connect" if installed and connected else None,
        "secondary_label": "重新授权" if installed and connected else None,
        "last_error": last_error,
    }


def run_action(db: Session, action: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Execute a Feishu plugin action."""
    if action == "connect":
        if not _feishu_enabled(db):
            raise ValueError("飞书同步已在配置中关闭")
        return feishu.start_login()
    if action == "create_table":
        if not _feishu_enabled(db):
            raise ValueError("飞书同步已在配置中关闭")
        name = str(payload.get("name") or "AI 简历初筛").strip()
        if len(name) < 2:
            raise ValueError("多维表格名称至少 2 个字符")
        return feishu.create_bitable(db, name)
    if action == "sync":
        if not _feishu_enabled(db):
            return {"processed": 0, "synced": 0, "failed": 0, "skipped": 0, "disabled": True}
        return feishu.sync_pending(db)
    if action == "check":
        status = feishu.get_status()
        return {
            "installed": bool(status.get("installed")),
            "connected": bool(status.get("connected")),
        }
    raise ValueError(f"不支持的飞书插件动作: {action}")
