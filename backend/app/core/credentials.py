"""Encrypted local credential store for cloud LLM API keys.

Keys entered in the settings page are encrypted with Fernet (AES-128-CBC +
HMAC) and stored under ``backend/data``. The encryption key and credential
file are created with owner-only permissions and are never returned by APIs.
"""

from __future__ import annotations

import json
import os
import stat
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_FILE = BACKEND_ROOT / "data" / "llm_credentials.json"


def _credentials_path() -> Path:
    override = os.environ.get("LLM_CREDENTIALS_FILE", "").strip()
    return Path(override) if override else DEFAULT_FILE


def _key_path() -> Path:
    return _credentials_path().with_suffix(".key")


def _chmod_private(path: Path) -> None:
    try:
        path.chmod(stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass


def _fernet() -> Fernet:
    key_path = _key_path()
    key_path.parent.mkdir(parents=True, exist_ok=True)
    if key_path.exists():
        raw_key = key_path.read_bytes().strip()
    else:
        raw_key = Fernet.generate_key()
        key_path.write_bytes(raw_key)
        _chmod_private(key_path)
    return Fernet(raw_key)


def _read_tokens() -> dict[str, str]:
    path = _credentials_path()
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    if not isinstance(data, dict):
        return {}
    return {str(k).lower(): str(v) for k, v in data.items() if isinstance(v, str)}


def _write_tokens(data: dict[str, str]) -> None:
    path = _credentials_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    _chmod_private(tmp)
    tmp.replace(path)


def set_secret(name: str, value: str) -> None:
    """Encrypt and persist one named secret."""
    key = name.strip().lower()
    secret = value.strip()
    if not key or not secret:
        raise ValueError("名称与密钥不能为空")
    tokens = _read_tokens()
    tokens[key] = _fernet().encrypt(secret.encode("utf-8")).decode("ascii")
    _write_tokens(tokens)


def delete_secret(name: str) -> None:
    """Remove a stored secret (no-op when absent)."""
    key = name.strip().lower()
    tokens = _read_tokens()
    if key in tokens:
        del tokens[key]
        _write_tokens(tokens)


def get_secret(name: str) -> str | None:
    """Decrypt and return a stored secret if present."""
    key = name.strip().lower()
    token = _read_tokens().get(key)
    if not token:
        return None
    try:
        value = _fernet().decrypt(token.encode("ascii")).decode("utf-8")
    except (InvalidToken, OSError, ValueError):
        return None
    return value.strip() or None


def set_api_key(provider: str, api_key: str) -> None:
    """Encrypt and persist one provider's API key."""
    set_secret(provider, api_key)


def delete_api_key(provider: str) -> None:
    """Remove a stored provider API key (no-op when absent)."""
    delete_secret(provider)


def get_api_key(provider: str) -> str | None:
    """Decrypt and return the stored key for ``provider`` if present."""
    return get_secret(provider)


def stored_providers() -> list[str]:
    """Providers that currently have an encrypted stored key."""
    return sorted(name for name in _read_tokens() if get_api_key(name))
