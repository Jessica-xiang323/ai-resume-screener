"""Health-check endpoints."""

from fastapi import APIRouter

from app.core.config import settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict[str, str]:
    """Return service liveness metadata."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
    }
