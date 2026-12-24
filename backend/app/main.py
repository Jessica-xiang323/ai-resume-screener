"""FastAPI application entry point."""

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import models  # noqa: F401  (registers ORM models on Base.metadata)
from app.api.auth import router as auth_router
from app.api.chat import router as chat_router
from app.api.health import router as health_router
from app.api.invites import router as invites_router
from app.api.profile import router as profile_router
from app.api.routes import router as api_router
from app.core.auth import UserRead, UserUpdate, auth_backend, current_active_user, fastapi_users
from app.core.config import settings
from app.core.migrations import (
    ensure_user_profile_columns,
    extract_legacy_users,
    restore_legacy_users,
)
from app.core.security import SecurityMiddleware
from app.core.seed import seed_admin_from_env
from app.db import Base, SessionLocal, engine
from app.services.config_store import ensure_seed


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    legacy_users = extract_legacy_users(engine)
    Base.metadata.create_all(bind=engine)
    ensure_user_profile_columns(engine)
    restore_legacy_users(engine, legacy_users)
    with SessionLocal() as db:
        ensure_seed(db)
        seed_admin_from_env(db)

    app = FastAPI(title=settings.app_name, version=settings.app_version)

    app.add_middleware(SecurityMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router, prefix="/api")
    app.include_router(auth_router, prefix="/api")
    app.include_router(invites_router, prefix="/api")
    app.include_router(profile_router, prefix="/api")
    app.include_router(chat_router, prefix="/api")
    app.include_router(
        fastapi_users.get_auth_router(auth_backend), prefix="/api/auth", tags=["auth"]
    )
    app.include_router(
        fastapi_users.get_users_router(UserRead, UserUpdate), prefix="/api/users", tags=["users"]
    )
    app.include_router(api_router, prefix="/api", dependencies=[Depends(current_active_user)])
    return app


app = create_app()
