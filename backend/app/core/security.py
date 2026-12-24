"""Rate limiting and request-size guards for abuse-prone endpoints."""

from __future__ import annotations

from typing import Awaitable, Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from limits import RateLimitItem, parse
from limits.storage import MemoryStorage
from limits.strategies import MovingWindowRateLimiter
from starlette.middleware.base import BaseHTTPMiddleware

MAX_JSON_BODY_BYTES = 512 * 1024
MAX_UPLOAD_BODY_BYTES = 60 * 1024 * 1024
UPLOAD_PATH = "/api/resumes/upload"

ROUTE_LIMITS: dict[tuple[str, str], RateLimitItem] = {
    ("POST", "/api/auth/login"): parse("10/minute"),
    ("POST", "/api/auth/register"): parse("5/hour"),
    ("POST", "/api/auth/setup"): parse("3/minute"),
    ("POST", "/api/invites"): parse("30/hour"),
}

_storage = MemoryStorage()
_limiter = MovingWindowRateLimiter(_storage)


def reset_rate_limits() -> None:
    """Clear in-memory counters (used by tests)."""
    _storage.reset()


def _client_key(request: Request) -> str:
    host = request.client.host if request.client else "unknown"
    return f"{host}:{request.url.path}"


class SecurityMiddleware(BaseHTTPMiddleware):
    """Apply per-route rate limits and reject oversized request bodies early."""

    async def dispatch(
        self, request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        limit = ROUTE_LIMITS.get((request.method, request.url.path))
        if limit is not None and not _limiter.hit(limit, _client_key(request)):
            return JSONResponse(
                status_code=429,
                content={"detail": "请求过于频繁，请稍后再试"},
                headers={"Retry-After": "60"},
            )

        if request.method in ("POST", "PUT", "PATCH"):
            limit_bytes = (
                MAX_UPLOAD_BODY_BYTES if request.url.path == UPLOAD_PATH else MAX_JSON_BODY_BYTES
            )
            raw_length = request.headers.get("content-length")
            if raw_length:
                try:
                    if int(raw_length) > limit_bytes:
                        return JSONResponse(
                            status_code=413, content={"detail": "请求内容过大"}
                        )
                except ValueError:
                    return JSONResponse(status_code=400, content={"detail": "无效的 Content-Length"})

        return await call_next(request)
