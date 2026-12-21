"""Plugin discovery, manifest loading, and action dispatch."""

from __future__ import annotations

import importlib
import json
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

PLUGINS_DIR = Path(__file__).resolve().parent


class PluginNotFound(Exception):
    """Raised when a plugin id is not installed."""


def list_manifests() -> dict[str, dict[str, Any]]:
    """Read every ``<plugin>/plugin.json`` manifest, keyed by plugin id."""
    manifests: dict[str, dict[str, Any]] = {}
    for path in sorted(PLUGINS_DIR.glob("*/plugin.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        plugin_id = str(data.get("id") or path.parent.name)
        data["id"] = plugin_id
        manifests[plugin_id] = data
    return manifests


def _module_for(plugin_id: str) -> Any:
    manifests = list_manifests()
    if plugin_id not in manifests:
        raise PluginNotFound(plugin_id)
    return importlib.import_module(f"app.plugins.{plugin_id}.plugin")


def list_plugins(db: Session) -> list[dict[str, Any]]:
    """Return manifest metadata plus live runtime state for every plugin."""
    manifests = list_manifests()
    result: list[dict[str, Any]] = []
    for plugin_id, manifest in manifests.items():
        module = _module_for(plugin_id)
        state = module.build_state(db) if hasattr(module, "build_state") else {}
        result.append({**manifest, **state})
    return result


def run_action(
    db: Session, plugin_id: str, action: str, payload: dict[str, Any] | None = None
) -> dict[str, Any]:
    """Dispatch one action to an installed plugin."""
    manifests = list_manifests()
    if plugin_id not in manifests:
        raise PluginNotFound(plugin_id)
    manifest = manifests[plugin_id]
    allowed = manifest.get("actions") or []
    if action not in allowed:
        raise ValueError(f"不支持的插件动作: {action}")
    module = _module_for(plugin_id)
    return module.run_action(db, action, payload or {})


def handle_oauth_callback(
    db: Session, plugin_id: str, code: str, state: str
) -> dict[str, Any]:
    """Handle an OAuth redirect for a plugin that supports remote authorization."""
    if plugin_id not in list_manifests():
        raise PluginNotFound(plugin_id)
    module = _module_for(plugin_id)
    if not hasattr(module, "handle_callback"):
        raise ValueError("该插件不支持 OAuth 回调")
    return module.handle_callback(db, code, state)
