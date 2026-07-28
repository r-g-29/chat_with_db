"""
app/config.py
─────────────
Centralised settings loaded from environment variables (or .env file).
All secrets are read once at startup via pydantic-settings.
"""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Supabase control plane ────────────────────────────────────────────────
    supabase_url: str
    supabase_service_key: str          # service-role key (bypasses RLS)
    supabase_anon_key: str             # used for JWT validation

    # ── Neon (Postgres) provisioning ─────────────────────────────────────────
    # Admin DSN used only during provisioning (CREATE DATABASE / CREATE ROLE).
    # Must connect as a superuser or a role with CREATEDB + CREATEROLE.
    neon_admin_dsn: str = ""
    neon_host: str = ""                # e.g. ep-xxx.us-east-2.aws.neon.tech
    neon_port: int = 5432

    # ── MongoDB Atlas provisioning ────────────────────────────────────────────
    # Atlas Administration API credentials
    # https://www.mongodb.com/docs/atlas/api/
    mongo_atlas_public_key: str = ""
    mongo_atlas_private_key: str = ""
    mongo_atlas_project_id: str = ""   # also called "groupId" in the API
    mongo_atlas_cluster_name: str = ""

    # Admin-level MongoDB URI used for provisioning operations
    mongo_admin_uri: str = ""

    # ── DuckDB (CSV / Excel) ──────────────────────────────────────────────────
    # Local directory where per-tenant .duckdb files are stored.
    duckdb_data_dir: str = "/data/duckdb"

    # ── App ───────────────────────────────────────────────────────────────────
    app_env: str = "development"
    secret_key: str = ""  # MUST be set in production (never use a default)

    # ── CORS ──────────────────────────────────────────────────────────────────
    allowed_origins: str = ""  # comma-separated list of allowed origins

    # ── Service-to-service auth ───────────────────────────────────────────────
    internal_execute_key: str = ""  # shared secret between API ↔ Provisioning
    log_level: str = "INFO"

    # ── Credential encryption ─────────────────────────────────────────────────
    # URL-safe base64-encoded 32-byte Fernet key.
    # Generate: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    # REQUIRED in production — leave empty only for local testing with mocked Supabase.
    encryption_key: str = ""

    # ── Query execution safety guards ─────────────────────────────────────────
    query_timeout_seconds: int = 10      # hard wall-clock timeout per query
    query_row_limit: int = 1000          # max rows returned by execute_query()


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings singleton (loaded once at startup)."""
    s = Settings()
    # Fail-fast: refuse to start in production with an empty secret key
    if s.app_env == "production" and not s.secret_key:
        raise RuntimeError(
            "SECRET_KEY must be set in production. "
            "Generate one with: python -c \"import secrets; print(secrets.token_urlsafe(32))\""
        )
    return s
