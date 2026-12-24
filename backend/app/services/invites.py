"""Invite-code generation, hashing, and atomic consumption."""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models import InviteCode, utcnow

INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
INVITE_PREFIX = "HR"


def normalize_invite_code(value: str) -> str:
    return value.strip().upper()


def hash_invite_code(value: str) -> str:
    return hashlib.sha256(normalize_invite_code(value).encode("utf-8")).hexdigest()


def generate_invite_code() -> str:
    groups = ["".join(secrets.choice(INVITE_ALPHABET) for _ in range(4)) for _ in range(3)]
    return f"{INVITE_PREFIX}-{'-'.join(groups)}"


def code_hint(value: str) -> str:
    normalized = normalize_invite_code(value)
    return f"••••-{normalized[-4:]}"


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def invite_status(invite: InviteCode) -> str:
    now = utcnow()
    if invite.revoked_at is not None:
        return "revoked"
    expires_at = _aware(invite.expires_at)
    if expires_at is not None and expires_at <= now:
        return "expired"
    if invite.used_count >= invite.max_uses:
        return "used"
    return "active"


def serialize_invite(invite: InviteCode, *, include_code: str | None = None) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": invite.id,
        "label": invite.label,
        "code_hint": invite.code_hint,
        "max_uses": invite.max_uses,
        "used_count": invite.used_count,
        "expires_at": invite.expires_at.isoformat() if invite.expires_at else None,
        "revoked_at": invite.revoked_at.isoformat() if invite.revoked_at else None,
        "created_at": invite.created_at.isoformat() if invite.created_at else None,
        "status": invite_status(invite),
    }
    if include_code is not None:
        data["code"] = include_code
    return data


def create_invite(
    db: Session,
    *,
    label: str,
    max_uses: int,
    expires_in_days: int,
    created_by: int | None,
) -> tuple[InviteCode, str]:
    for _ in range(5):
        code = generate_invite_code()
        digest = hash_invite_code(code)
        if db.query(InviteCode.id).filter_by(code_hash=digest).first() is None:
            break
    else:
        raise ValueError("邀请码生成失败，请重试")
    invite = InviteCode(
        code_hash=digest,
        code_hint=code_hint(code),
        label=label,
        max_uses=max_uses,
        used_count=0,
        expires_at=utcnow() + timedelta(days=expires_in_days),
        created_by=created_by,
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)
    return invite, code


def consume_invite(db: Session, raw_code: str) -> InviteCode:
    """Atomically claim one use of an active invite code or raise ValueError."""
    normalized = normalize_invite_code(raw_code)
    if not normalized:
        raise ValueError("请输入邀请码")
    digest = hash_invite_code(normalized)
    invite = db.query(InviteCode).filter(InviteCode.code_hash == digest).first()
    now = utcnow()
    if invite is None:
        raise ValueError("邀请码无效")
    if invite.revoked_at is not None:
        raise ValueError("邀请码已被撤销")
    expires_at = _aware(invite.expires_at)
    if expires_at is not None and expires_at <= now:
        raise ValueError("邀请码已过期")
    if invite.used_count >= invite.max_uses:
        raise ValueError("邀请码使用次数已用完")
    result = db.execute(
        update(InviteCode)
        .where(
            InviteCode.id == invite.id,
            InviteCode.revoked_at.is_(None),
            InviteCode.used_count < InviteCode.max_uses,
        )
        .values(used_count=InviteCode.used_count + 1)
    )
    if result.rowcount != 1:
        db.rollback()
        raise ValueError("邀请码无效或已过期")
    db.commit()
    db.refresh(invite)
    return invite


def release_invite(db: Session, invite_id: int) -> None:
    """Return one claimed invite use when account creation fails."""
    db.execute(
        update(InviteCode)
        .where(InviteCode.id == invite_id, InviteCode.used_count > 0)
        .values(used_count=InviteCode.used_count - 1)
    )
    db.commit()
