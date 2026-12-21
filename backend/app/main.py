"""FastAPI application entry point."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import models  # noqa: F401  (registers ORM models on Base.metadata)
from app.api.health import router as health_router
from app.api.routes import router as api_router
from app.core.config import settings
from app.db import Base, SessionLocal, engine
from app.services.config_store import ensure_seed


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        ensure_seed(db)

    app = FastAPI(title=settings.app_name, version=settings.app_version)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router, prefix="/api")
    app.include_router(api_router, prefix="/api")
    return app


app = create_app()
