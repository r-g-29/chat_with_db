"""
app/main.py
───────────
FastAPI application factory.

Registers all routers, configures CORS, and sets up startup/shutdown hooks.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import auth, datasets

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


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

    app = FastAPI(
        title="Chat-with-Database API",
        description=(
            "Data provisioning, ingestion, and schema introspection service. "
            "See docs/api-contract.md for the full API contract."
        ),
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    # ── CORS ──────────────────────────────────────────────────────────────────
    # Tighten origins in production.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"] if settings.app_env == "development" else [],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # -- Routers -----------------------------------------------------------
    app.include_router(auth.router)
    app.include_router(datasets.router)

    @app.get("/health", tags=["meta"])
    async def health_check():
        return {"status": "ok"}

    return app


app = create_app()
