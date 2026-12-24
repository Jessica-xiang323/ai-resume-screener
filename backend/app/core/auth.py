"""Authentication wiring built on fastapi-users.

Stack: fastapi-users 15 (user management, login/logout, /users/me) with the
SQLAlchemy adapter, Argon2id password hashing (pwdlib), JWT session tokens
stored in an HttpOnly cookie, and PyJWT signing.
"""

from __future__ import annotations

import os
import secrets
import stat
from datetime import datetime
from typing import AsyncGenerator

from fastapi import Depends
from fastapi_users import BaseUserManager, FastAPIUsers, IntegerIDMixin, schemas
from fastapi_users.authentication import AuthenticationBackend, CookieTransport, JWTStrategy
from fastapi_users_db_sqlalchemy import SQLAlchemyUserDatabase
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import BACKEND_ROOT, settings
from app.db import get_async_session
from app.models import User
from app.services import avatars

COOKIE_NAME = "screener_session"
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128


def get_auth_secret() -> str:
    """Return the signing secret from env or a 0600 file under backend/data."""
    configured = (settings.auth_secret or os.environ.get("AUTH_SECRET", "")).strip()
    if configured:
        return configured
    path = BACKEND_ROOT / "data" / "auth_secret"
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        secret = path.read_text(encoding="utf-8").strip()
        if secret:
            return secret
    secret = secrets.token_hex(32)
    path.write_text(secret + "\n", encoding="utf-8")
    try:
        path.chmod(stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass
    return secret


class UserRead(schemas.BaseUser[int]):
    """Public user representation returned by /api/auth/* and /api/users/me."""

    display_name: str | None = None
    avatar_version: int = 0
    has_avatar: bool = False
    created_at: datetime | None = None
    last_login_at: datetime | None = None


class UserCreate(schemas.BaseUserCreate):
    """Registration/setup payload with explicit password constraints."""

    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH)


class UserUpdate(schemas.BaseUserUpdate):
    """Profile update payload; password changes enforce the same policy."""

    password: str | None = Field(
        default=None, min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH
    )


def serialize_user(user: User) -> dict:
    """Serialize a User ORM row into the UserRead JSON shape."""
    return UserRead.model_validate(
        {
            "id": user.id,
            "email": user.email,
            "is_active": user.is_active,
            "is_superuser": user.is_superuser,
            "is_verified": user.is_verified,
            "display_name": user.display_name,
            "avatar_version": int(user.avatar_version or 0),
            "has_avatar": avatars.avatar_path(user.id).exists(),
            "created_at": user.created_at,
            "last_login_at": user.last_login_at,
        }
    ).model_dump(mode="json")


async def get_user_db(
    session: AsyncSession = Depends(get_async_session),
) -> AsyncGenerator[SQLAlchemyUserDatabase, None]:
    yield SQLAlchemyUserDatabase(session, User)


from app.models import utcnow  # noqa: E402


class UserManager(IntegerIDMixin, BaseUserManager[User, int]):
    reset_password_token_secret = get_auth_secret()
    verification_token_secret = get_auth_secret()

    async def on_after_login(self, user: User, request=None, response=None) -> None:
        await self.user_db.update(user, {"last_login_at": utcnow()})


async def get_user_manager(
    user_db: SQLAlchemyUserDatabase = Depends(get_user_db),
) -> AsyncGenerator[UserManager, None]:
    yield UserManager(user_db)


cookie_transport = CookieTransport(
    cookie_name=COOKIE_NAME,
    cookie_max_age=settings.auth_token_expire_minutes * 60,
    cookie_secure=settings.auth_cookie_secure,
    cookie_httponly=True,
    cookie_samesite="lax",
)


def get_jwt_strategy() -> JWTStrategy:
    return JWTStrategy(
        secret=get_auth_secret(),
        lifetime_seconds=settings.auth_token_expire_minutes * 60,
    )


auth_backend = AuthenticationBackend(
    name="cookie",
    transport=cookie_transport,
    get_strategy=get_jwt_strategy,
)

fastapi_users = FastAPIUsers[User, int](get_user_manager, [auth_backend])
current_active_user = fastapi_users.current_user(active=True)
optional_current_user = fastapi_users.current_user(optional=True, active=True)
