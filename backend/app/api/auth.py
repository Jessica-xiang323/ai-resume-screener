"""Auth state and first-run administrator setup on top of fastapi-users."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi_users import exceptions
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.auth import (
    MAX_PASSWORD_LENGTH,
    MIN_PASSWORD_LENGTH,
    UserCreate,
    UserManager,
    get_user_manager,
    optional_current_user,
    serialize_user,
)
from app.db import get_db
from app.models import User
from app.services import invites as invite_service

router = APIRouter(prefix="/auth", tags=["auth"])


class SetupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH)


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH)
    invite_code: str = Field(min_length=4, max_length=64)


@router.get("/state")
def auth_state(
    db: Session = Depends(get_db),
    user: User | None = Depends(optional_current_user),
) -> dict[str, Any]:
    """Public auth state used by the frontend gate."""
    has_users = db.query(User.id).first() is not None
    return {
        "setup_required": not has_users,
        "authenticated": user is not None,
        "user": serialize_user(user) if user else None,
    }


@router.post("/setup")
async def setup_account(
    payload: SetupIn,
    db: Session = Depends(get_db),
    user_manager: UserManager = Depends(get_user_manager),
) -> dict[str, Any]:
    """Create the first administrator account; closed once any user exists."""
    if db.query(User.id).first() is not None:
        raise HTTPException(status_code=409, detail="管理员账号已初始化，请直接登录")
    email = payload.email.strip().lower()
    try:
        user = await user_manager.create(
            UserCreate(
                email=email,
                password=payload.password,
                is_active=True,
                is_superuser=True,
                is_verified=True,
            )
        )
    except exceptions.UserAlreadyExists as exc:
        raise HTTPException(status_code=409, detail="该邮箱已注册") from exc
    except exceptions.InvalidPasswordException as exc:
        raise HTTPException(status_code=400, detail="密码不符合要求") from exc
    return {"user": serialize_user(user)}


@router.post("/register")
async def register_account(
    payload: RegisterIn,
    db: Session = Depends(get_db),
    user_manager: UserManager = Depends(get_user_manager),
) -> dict[str, Any]:
    """Create a regular account gated by a valid invite code."""
    email = payload.email.strip().lower()
    if db.query(User.id).filter(func.lower(User.email) == email).first() is not None:
        raise HTTPException(status_code=409, detail="该邮箱已注册")
    try:
        invite = invite_service.consume_invite(db, payload.invite_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    try:
        user = await user_manager.create(
            UserCreate(
                email=email,
                password=payload.password,
                is_active=True,
                is_superuser=False,
                is_verified=True,
            )
        )
    except exceptions.UserAlreadyExists as exc:
        invite_service.release_invite(db, invite.id)
        raise HTTPException(status_code=409, detail="该邮箱已注册") from exc
    except exceptions.InvalidPasswordException as exc:
        invite_service.release_invite(db, invite.id)
        raise HTTPException(status_code=400, detail="密码不符合要求") from exc
    except Exception:
        invite_service.release_invite(db, invite.id)
        raise
    return {"user": serialize_user(user)}
