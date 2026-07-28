"""
app/main.py
───────────
FastAPI application factory.

Registers all routers, configures CORS, and sets up startup/shutdown hooks.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings

# ── Rate Limiting ────────────────────────────────────────────────────────────
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

limiter = Limiter(key_func=get_remote_address)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


# ── Security Headers Middleware ──────────────────────────────────────────────
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Add standard security headers to every response."""
    async def dispatch(self, request, call_next):
        settings = get_settings()
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if settings.app_env == "production":
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup / shutdown hooks."""
    settings = get_settings()
    logging.getLogger(__name__).info(
        "Starting chat-with-db backend (env=%s)", settings.app_env
    )
    yield
    logging.getLogger(__name__).info("Shutting down.")


def create_app() -> FastAPI:
    settings = get_settings()
    is_production = settings.app_env == "production"

    app = FastAPI(
        title="Chat-with-Database API",
        description=(
            "Data provisioning, ingestion, and schema introspection service. "
            "See docs/api-contract.md for the full API contract."
        ),
        version="0.1.0",
        lifespan=lifespan,
        # Fix #8: Disable Swagger/ReDoc docs in production
        docs_url=None if is_production else "/docs",
        redoc_url=None if is_production else "/redoc",
    )

    # ── Rate Limiter State ───────────────────────────────────────────────
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    # ── Fix #12: Security Headers ────────────────────────────────────────
    app.add_middleware(SecurityHeadersMiddleware)

    # ── Fix #11: HTTPS Enforcement ───────────────────────────────────────
    # NOTE: Render terminates TLS at the load balancer and proxies HTTP to
    # the container.  HTTPSRedirectMiddleware would redirect *every* request
    # because uvicorn only sees plain HTTP.  We rely on Render's built-in
    # HTTPS enforcement instead.  Uncomment below only if your platform
    # passes through TLS end-to-end:
    # if is_production:
    #     from fastapi.middleware.httpsredirect import HTTPSRedirectMiddleware
    #     app.add_middleware(HTTPSRedirectMiddleware)

    # ── Fix #2: CORS — Whitelist specific origins ────────────────────────
    allowed_origins = [
        o.strip() for o in settings.allowed_origins.split(",") if o.strip()
    ]
    if not allowed_origins and not is_production:
        # Permissive in development if no explicit origins are set
        allowed_origins = ["*"]

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Internal-Key"],
    )

    # -- Routers -----------------------------------------------------------
    from app.routers import auth, datasets
    app.include_router(auth.router)
    app.include_router(datasets.router)

    @app.get("/health", tags=["meta"])
    async def health_check():
        return {"status": "ok"}

    return app


app = create_app()
