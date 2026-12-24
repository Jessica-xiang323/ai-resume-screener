"""Seed a bootstrap administrator from environment variables."""

from __future__ import annotations

from fastapi_users.password import PasswordHelper
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import User


def seed_admin_from_env(db: Session) -> None:
    """Create the configured administrator when absent (never resets an existing one)."""
    email = (settings.admin_email or "").strip().lower()
    password = settings.admin_password or ""
    if not email or not password:
        return
    existing = db.query(User).filter(func.lower(User.email) == email).first()
    if existing is not None:
        return
    helper = PasswordHelper()
    user = User(
        email=email,
        hashed_password=helper.hash(password),
        is_active=True,
        is_superuser=True,
        is_verified=True,
    )
    db.add(user)
    db.commit()
