"""Feishu connector backed by the official lark-cli (browser consent, keychain)."""

from __future__ import annotations

import json
import re
import subprocess
import threading
import time
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.models import ConnectorState, SyncOutbox, utcnow

FIELD_TYPES: tuple[tuple[str, str], ...] = (
    ("name", "text"),
    ("phone", "text"),
    ("email", "text"),
    ("job_title", "text"),
    ("match_score", "number"),
    ("quality_score", "number"),
    ("tags", "text"),
    ("decision", "text"),
    ("ai_decision", "text"),
)
FIXED_ID_FIELDS: tuple[tuple[str, str], ...] = (("候选人ID", "number"), ("岗位ID", "number"))
MAX_SYNC_ATTEMPTS = 5


def build_table_fields(mapping: dict[str, Any]) -> list[dict[str, str]]:
    """Build Bitable columns from the same mapping used by sync payloads."""
    fields: list[dict[str, str]] = []
    seen: set[str] = set()
    for key, field_type in FIELD_TYPES:
        raw_name = mapping.get(key) if isinstance(mapping, dict) else None
        name = str(raw_name or key).strip()
        if not name or name in seen:
            continue
        fields.append({"name": name, "type": field_type})
        seen.add(name)
    for name, field_type in FIXED_ID_FIELDS:
        if name not in seen:
            fields.append({"name": name, "type": field_type})
            seen.add(name)
    return fields


@dataclass
class CliResult:
    returncode: int
    stdout: str
    stderr: str


def extract_url(text: str) -> str | None:
    """Extract the first http(s) URL from CLI output."""
    match = re.search(r"https?://[^\s'\"<>]+", text or "")
    if not match:
        return None
    return match.group(0).rstrip(").,;\"'）】")


def _run_cli(args: list[str], timeout: int = 120) -> CliResult:
    """Run lark-cli and capture output; raise actionable errors when unavailable."""
    try:
        completed = subprocess.run(
            ["lark-cli", *args],
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except FileNotFoundError as exc:
        raise RuntimeError(
            "未检测到 lark-cli，请先运行: npx @larksuite/cli@latest install"
        ) from exc
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(f"lark-cli 执行超时: {' '.join(args[:3])}") from exc
    return CliResult(completed.returncode, completed.stdout or "", completed.stderr or "")


def _spawn_flow(args: list[str], wait_seconds: float = 10.0) -> dict[str, Any]:
    """Launch an interactive lark-cli flow, returning the authorization URL early."""
    try:
        process = subprocess.Popen(
            ["lark-cli", *args],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
    except FileNotFoundError as exc:
        raise RuntimeError(
            "未检测到 lark-cli，请先运行: npx @larksuite/cli@latest install"
        ) from exc
    collected: list[str] = []
    found_url: list[str | None] = [None]
    lock = threading.Lock()

    def _reader() -> None:
        assert process.stdout is not None
        for line in process.stdout:
            with lock:
                collected.append(line)
                if found_url[0] is None:
                    found_url[0] = extract_url(line)
        process.wait()

    reader = threading.Thread(target=_reader, daemon=True)
    reader.start()
    deadline = time.time() + wait_seconds
    while time.time() < deadline and found_url[0] is None and process.poll() is None:
        time.sleep(0.1)
    if process.poll() is not None:
        # Fast-exiting CLI: give the reader a moment to collect final output.
        reader.join(timeout=2.0)
    with lock:
        output = "".join(collected)
    url = found_url[0] or extract_url(output)
    return {"url": url, "output": output, "pid": process.pid, "returncode": process.poll()}


def start_config_init() -> dict[str, Any]:
    """Start ``lark-cli config init --new`` for one-click app creation."""
    return _spawn_flow(["config", "init", "--new"])


def start_login() -> dict[str, Any]:
    """Start browser-consent OAuth login; the CLI stays alive to finish polling."""
    return _spawn_flow(["auth", "login", "--recommend", "--json"])


def get_status() -> dict[str, Any]:
    """Report whether lark-cli is installed and logged in."""
    try:
        result = _run_cli(["auth", "status"], timeout=30)
    except RuntimeError as exc:
        message = str(exc)
        return {
            "installed": "未检测到 lark-cli" not in message,
            "connected": False,
            "message": message,
            "output": "",
        }
    output = (result.stdout + "\n" + result.stderr).strip()
    parsed = _parse_json_output(output)
    connected = False
    if isinstance(parsed, dict) and isinstance(parsed.get("identities"), dict):
        user_identity = parsed["identities"].get("user") or {}
        connected = bool(user_identity.get("available")) and user_identity.get("status") in (
            "ready",
            "needs_refresh",
        )
    else:
        connected = result.returncode == 0 and not re.search(
            r"not logged in|未登录|no logged|not authenticated", output, re.IGNORECASE
        )
    return {
        "installed": True,
        "connected": connected,
        "message": output[:2000],
        "output": output[:4000],
    }


def _extract_first(data: Any, keys: tuple[str, ...]) -> str | None:
    if isinstance(data, dict):
        for key in keys:
            value = data.get(key)
            if isinstance(value, str) and value:
                return value
        if (
            "record_id_list" in data
            and isinstance(data["record_id_list"], list)
            and data["record_id_list"]
        ):
            first = data["record_id_list"][0]
            if isinstance(first, str):
                return first
            if isinstance(first, dict):
                return _extract_first(first, keys)
        for value in data.values():
            found = _extract_first(value, keys)
            if found:
                return found
    if isinstance(data, list):
        for item in data:
            found = _extract_first(item, keys)
            if found:
                return found
    return None


def _parse_json_output(text: str) -> Any:
    stripped = (text or "").strip()
    if not stripped:
        return None
    for start_char, end_char in (("{", "}"), ("[", "]")):
        start = stripped.find(start_char)
        end = stripped.rfind(end_char)
        if start != -1 and end > start:
            try:
                return json.loads(stripped[start : end + 1])
            except json.JSONDecodeError:
                continue
    return None


def _parse_token(text: str, keys: tuple[str, ...]) -> str | None:
    parsed = _parse_json_output(text)
    found = _extract_first(parsed, keys)
    if found:
        return found
    pattern = "|".join(re.escape(key) for key in keys)
    match = re.search(rf"(?:{pattern})[\"'\s:=]+([A-Za-z0-9_-]+)", text or "")
    return match.group(1) if match else None


def get_connector_state(db: Session) -> ConnectorState | None:
    return db.query(ConnectorState).filter_by(name="feishu").first()


def _list_tables(base_token: str) -> dict[str, str]:
    """Return {table_name: table_id} from lark-cli base +table-list."""
    listing = _run_cli(
        ["base", "+table-list", "--base-token", base_token, "--as", "user", "--json"],
        timeout=60,
    )
    parsed = _parse_json_output(listing.stdout + "\n" + listing.stderr)
    tables: dict[str, str] = {}
    data = parsed.get("data") if isinstance(parsed, dict) else None
    items = data.get("tables") if isinstance(data, dict) else None
    if isinstance(items, list):
        for item in items:
            if isinstance(item, dict) and item.get("name") and item.get("id"):
                tables[str(item["name"])] = str(item["id"])
    return tables


def create_bitable(db: Session, name: str = "AI 简历初筛") -> dict[str, Any]:
    """Create a Bitable with the two screening tables via lark-cli."""
    existing = get_connector_state(db)
    if existing is not None and (existing.meta or {}).get("base_token"):
        meta = existing.meta
        return {
            "status": existing.status,
            "base_token": meta.get("base_token"),
            "passed_table_id": meta.get("passed_table_id"),
            "talent_table_id": meta.get("talent_table_id"),
            "meta": meta,
            "reused": True,
        }
    from app.services import config_store

    published = config_store.ensure_seed(db)
    mapping = (published.data.get("field_mapping") or {}).get("feishu") or {}
    fields_text = json.dumps(build_table_fields(mapping), ensure_ascii=False)
    created = _run_cli(
        [
            "base",
            "+base-create",
            "--name",
            name,
            "--table-name",
            "初筛通过跟进",
            "--fields",
            fields_text,
            "--as",
            "user",
        ],
        timeout=120,
    )
    if created.returncode != 0:
        raise RuntimeError(
            f"创建多维表格失败: {(created.stderr or created.stdout).strip()[:500]}"
        )
    combined = created.stdout + "\n" + created.stderr
    base_token = _parse_token(combined, ("base_token", "app_token"))
    if not base_token:
        raise RuntimeError("lark-cli 已执行但未能解析 base_token，请查看输出后重试")

    tables = _list_tables(base_token)
    table_id = tables.get("初筛通过跟进") or _parse_token(combined, ("table_id",))
    if not table_id:
        table_id = _parse_token(combined, ("table_id",))

    second = _run_cli(
        [
            "base",
            "+table-create",
            "--base-token",
            base_token,
            "--name",
            "人才池",
            "--fields",
            fields_text,
            "--as",
            "user",
        ],
        timeout=120,
    )
    second_output = second.stdout + "\n" + second.stderr
    if second.returncode != 0:
        raise RuntimeError(
            f"创建人才池数据表失败: {(second.stderr or second.stdout).strip()[:500]}"
        )
    tables = _list_tables(base_token)
    talent_table_id = tables.get("人才池") or _parse_token(second_output, ("table_id",))

    state = get_connector_state(db)
    if state is None:
        state = ConnectorState(name="feishu", status="connected", meta={})
        db.add(state)
    state.status = "connected"
    state.meta = {
        "base_name": name,
        "base_token": base_token,
        "passed_table_id": table_id,
        "talent_table_id": talent_table_id,
        "create_output": created.stdout[:2000],
        "second_table_output": second_output[:1000],
    }
    db.commit()
    db.refresh(state)
    return {
        "status": state.status,
        "base_token": base_token,
        "passed_table_id": table_id,
        "talent_table_id": talent_table_id,
        "meta": state.meta,
    }


def upsert_record(db: Session, outbox: SyncOutbox) -> str | None:
    """Create or update one Feishu record for a sync outbox item."""
    state = get_connector_state(db)
    meta = (state.meta if state else {}) or {}
    base_token = meta.get("base_token")
    table_key = "passed_table_id" if outbox.target_table == "passed" else "talent_table_id"
    table_id = meta.get(table_key)
    if not state or not base_token or not table_id:
        raise RuntimeError("飞书未完成授权或未创建多维表格，请先在设置页连接飞书并一键创建")
    base_args = [
        "--base-token",
        str(base_token),
        "--table-id",
        str(table_id),
        "--as",
        "user",
    ]
    if outbox.external_record_id:
        body = {"update_records": {outbox.external_record_id: outbox.payload}}
        result = _run_cli(
            [
                "base",
                "+record-batch-update",
                *base_args,
                "--json",
                json.dumps(body, ensure_ascii=False),
            ],
            timeout=60,
        )
        if result.returncode != 0:
            raise RuntimeError((result.stderr or result.stdout).strip()[:500])
        return outbox.external_record_id

    body = {"create_records": [outbox.payload]}
    result = _run_cli(
        [
            "base",
            "+record-batch-create",
            *base_args,
            "--json",
            json.dumps(body, ensure_ascii=False),
        ],
        timeout=60,
    )
    if result.returncode != 0:
        raise RuntimeError((result.stderr or result.stdout).strip()[:500])
    return _extract_first(_parse_json_output(result.stdout), ("record_id", "id"))


def _sync_item(db: Session, item: SyncOutbox, summary: dict[str, Any]) -> None:
    summary["processed"] += 1
    try:
        record_id = upsert_record(db, item)
    except Exception as exc:
        message = str(exc)
        if "未完成授权" in message or "未创建多维表格" in message:
            item.status = "pending"
            item.last_error = message[:500]
            item.updated_at = utcnow()
            summary["skipped"] += 1
        else:
            item.attempts = (item.attempts or 0) + 1
            item.status = "failed"
            item.last_error = message[:500]
            summary["failed"] += 1
    else:
        item.attempts = (item.attempts or 0) + 1
        item.status = "synced"
        item.last_error = None
        if record_id:
            item.external_record_id = record_id
        summary["synced"] += 1
    db.commit()


def sync_pending(db: Session, limit: int = 20) -> dict[str, Any]:
    """Sync a fair batch of pending/failed rows; retries are capped."""
    summary = {"processed": 0, "synced": 0, "failed": 0, "skipped": 0}
    items = (
        db.query(SyncOutbox)
        .filter(
            SyncOutbox.status.in_(["pending", "failed"]),
            SyncOutbox.attempts < MAX_SYNC_ATTEMPTS,
        )
        .order_by(SyncOutbox.updated_at.asc(), SyncOutbox.id.asc())
        .limit(limit)
        .all()
    )
    for item in items:
        _sync_item(db, item, summary)
    return summary


def sync_evaluation(db: Session, evaluation_id: int) -> dict[str, Any]:
    """Sync only the outbox rows belonging to one evaluation."""
    summary = {"processed": 0, "synced": 0, "failed": 0, "skipped": 0}
    items = (
        db.query(SyncOutbox)
        .filter(
            SyncOutbox.evaluation_id == evaluation_id,
            SyncOutbox.status.in_(["pending", "failed"]),
            SyncOutbox.attempts < MAX_SYNC_ATTEMPTS,
        )
        .order_by(SyncOutbox.id.asc())
        .all()
    )
    for item in items:
        _sync_item(db, item, summary)
    return summary
