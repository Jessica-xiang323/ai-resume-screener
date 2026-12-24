"""Lightweight startup migrations for local SQLite databases."""

from __future__ import annotations

from typing import Any

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def extract_legacy_users(engine: Engine) -> list[dict[str, Any]]:
    """Read and drop the pre-fastapi-users `users` table if its schema is old.

    The earlier custom auth table stored `username` / `password_hash`. Argon2
    hashes remain valid, so accounts are mapped to an email-like login and
    restored after fastapi-users creates the new table.
    """
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return []
    columns = {column["name"] for column in inspector.get_columns("users")}
    if "email" in columns:
        return []
    select_cols = [name for name in ("username", "password_hash", "created_at") if name in columns]
    with engine.begin() as connection:
        rows = connection.execute(
            text(f"SELECT {', '.join(select_cols)} FROM users")
        ).mappings().all()
        connection.execute(text("DROP TABLE users"))
    return [dict(row) for row in rows]


def restore_legacy_users(engine: Engine, rows: list[dict[str, Any]]) -> None:
    """Insert extracted legacy accounts into the new fastapi-users table."""
    if not rows:
        return
    with engine.begin() as connection:
        for row in rows:
            raw_username = str(row.get("username") or "").strip()
            if not raw_username:
                continue
            email = raw_username if "@" in raw_username else f"{raw_username}@local.invalid"
            connection.execute(
                text(
                    "INSERT INTO users "
                    "(email, hashed_password, is_active, is_superuser, is_verified, created_at) "
                    "VALUES (:email, :hashed_password, 1, 1, 1, :created_at)"
                ),
                {
                    "email": email,
                    "hashed_password": row.get("password_hash") or "",
                    "created_at": row.get("created_at"),
                },
            )


def ensure_user_profile_columns(engine: Engine) -> None:
    """Add display_name / avatar_version columns to an existing users table."""
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return
    columns = {column["name"] for column in inspector.get_columns("users")}
    with engine.begin() as connection:
        if "display_name" not in columns:
            connection.execute(text("ALTER TABLE users ADD COLUMN display_name VARCHAR(64)"))
        if "avatar_version" not in columns:
            connection.execute(
                text("ALTER TABLE users ADD COLUMN avatar_version INTEGER NOT NULL DEFAULT 0")
            )
