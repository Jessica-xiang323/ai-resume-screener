"""Profile extensions beyond fastapi-users: display name, avatar, activity."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import current_active_user, serialize_user
from app.db import get_db
from app.models import Evaluation, User, utcnow
from app.services import avatars

router = APIRouter(tags=["profile"])
MAX_AVATAR_BYTES = 2 * 1024 * 1024


class ProfileUpdateIn(BaseModel):
    display_name: str | None = Field(default=None, max_length=64)


def _sync_user(db: Session, user: User) -> User:
    db_user = db.get(User, user.id)
    if db_user is None:
        raise HTTPException(status_code=404, detail="账号不存在")
    return db_user


@router.patch("/users/me/profile")
def update_profile_details(
    payload: ProfileUpdateIn,
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    db_user = _sync_user(db, user)
    name = (payload.display_name or "").strip()
    db_user.display_name = name[:64] or None
    db.commit()
    db.refresh(db_user)
    return serialize_user(db_user)


@router.post("/users/me/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="请选择图片文件")
    if len(data) > MAX_AVATAR_BYTES:
        raise HTTPException(status_code=413, detail="头像图片不能超过 2MB")
    try:
        avatars.save_avatar(user.id, data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    db_user = _sync_user(db, user)
    db_user.avatar_version = int(db_user.avatar_version or 0) + 1
    db.commit()
    db.refresh(db_user)
    return serialize_user(db_user)


@router.get("/users/me/avatar")
def get_avatar(user: User = Depends(current_active_user)) -> FileResponse:
    path = avatars.avatar_path(user.id)
    if not path.exists():
        raise HTTPException(status_code=404, detail="尚未设置头像")
    return FileResponse(
        path,
        media_type="image/png",
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.delete("/users/me/avatar")
def remove_avatar(
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    avatars.delete_avatar(user.id)
    db_user = _sync_user(db, user)
    db_user.avatar_version = int(db_user.avatar_version or 0) + 1
    db.commit()
    db.refresh(db_user)
    return serialize_user(db_user)


@router.get("/profile/activity")
def profile_activity(
    days: int = Query(default=365, ge=30, le=730),
    user: User = Depends(current_active_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Daily screening evaluation counts for the profile activity heatmap."""
    today = utcnow().date()
    start = today - timedelta(days=days - 1)
    counts: dict[str, int] = {}
    for (created_at,) in db.query(Evaluation.created_at).all():
        if created_at is None:
            continue
        aware = created_at if created_at.tzinfo else created_at.replace(tzinfo=UTC)
        day = aware.astimezone(UTC).date()
        if start <= day <= today:
            key = day.isoformat()
            counts[key] = counts.get(key, 0) + 1
    series = [
        {
            "date": (start + timedelta(days=offset)).isoformat(),
            "count": counts.get((start + timedelta(days=offset)).isoformat(), 0),
        }
        for offset in range(days)
    ]
    return {"days": series, "total": sum(counts.values())}
