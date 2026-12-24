"""Superuser-only invite code management."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import fastapi_users
from app.db import get_db
from app.models import InviteCode, User, utcnow
from app.services import invites as invite_service

router = APIRouter(prefix="/invites", tags=["invites"])
current_superuser = fastapi_users.current_user(active=True, superuser=True)


class InviteIn(BaseModel):
    label: str = Field(default="", max_length=100)
    max_uses: int = Field(default=1, ge=1, le=100)
    expires_in_days: int = Field(default=7, ge=1, le=90)


@router.get("")
def list_invites(
    db: Session = Depends(get_db),
    _user: User = Depends(current_superuser),
) -> list[dict[str, Any]]:
    items = db.query(InviteCode).order_by(InviteCode.id.desc()).limit(100).all()
    return [invite_service.serialize_invite(item) for item in items]


@router.post("")
def create_invite(
    payload: InviteIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_superuser),
) -> dict[str, Any]:
    try:
        invite, code = invite_service.create_invite(
            db,
            label=payload.label.strip(),
            max_uses=payload.max_uses,
            expires_in_days=payload.expires_in_days,
            created_by=user.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return invite_service.serialize_invite(invite, include_code=code)


@router.post("/{invite_id}/revoke")
def revoke_invite(
    invite_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(current_superuser),
) -> dict[str, Any]:
    invite = db.get(InviteCode, invite_id)
    if invite is None:
        raise HTTPException(status_code=404, detail="邀请码不存在")
    if invite.revoked_at is None:
        invite.revoked_at = utcnow()
        db.commit()
        db.refresh(invite)
    return invite_service.serialize_invite(invite)
