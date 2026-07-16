"""
app/provisioning/neon.py
────────────────────────
NeonProvisioner — provisions an isolated Postgres database on Neon.

Strategy (psycopg2 admin connection):
  1. Connect to Neon with the admin/superuser DSN.
  2. CREATE DATABASE named after the dataset_id (sanitised).
  3. CREATE ROLE with a generated password (scoped credentials).
  4. GRANT ALL PRIVILEGES ON DATABASE to the new role.
  5. Connect to the new DB and set the role as the default owner
     (so objects created during ingestion belong to the scoped role).

The admin connection must be established with autocommit=True because
CREATE DATABASE / CREATE ROLE cannot run inside a transaction block.
"""

from __future__ import annotations

import logging
import re
import secrets
import string

import psycopg2
import psycopg2.extensions

from app.config import get_settings
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)

# Characters allowed in generated passwords
_PWD_ALPHABET = string.ascii_letters + string.digits + "!@#$%^&*"
_PWD_LENGTH = 32


def _safe_identifier(dataset_id: str) -> str:
    """
    Convert a UUID to a safe Postgres identifier.
    Postgres identifiers are max 63 bytes; we prefix with 't_' to avoid
    leading-digit issues and strip non-alphanum characters.
    Example: '3f8a...' → 't_3f8a...'
    """
    clean = re.sub(r"[^a-zA-Z0-9]", "", dataset_id)
    return f"t_{clean}"[:63]


def _generate_password() -> str:
    return "".join(secrets.choice(_PWD_ALPHABET) for _ in range(_PWD_LENGTH))


class NeonProvisioner:
    """Provisions an isolated Neon Postgres database for a single tenant."""

    def __init__(self) -> None:
        self._settings = get_settings()

    # ── Public interface ──────────────────────────────────────────────────────

    async def provision(self, dataset_id: str, user_id: str) -> ProvisionResult:
        """
        Create a dedicated database and scoped role on Neon.

        Returns a ProvisionResult with the scoped DSN for this tenant.
        """
        db_name = _safe_identifier(dataset_id)
        role_name = f"{db_name}_role"
        password = _generate_password()

        logger.info("Provisioning Neon DB '%s' for dataset %s", db_name, dataset_id)

        conn = self._admin_connect()
        try:
            with conn.cursor() as cur:
                # CREATE ROLE first (idempotent-ish via DO block)
                cur.execute(
                    f"""
                    DO $$
                    BEGIN
                        IF NOT EXISTS (
                            SELECT 1 FROM pg_roles WHERE rolname = '{role_name}'
                        ) THEN
                            CREATE ROLE "{role_name}"
                                WITH LOGIN
                                     PASSWORD '{password}'
                                     CONNECTION LIMIT 5;
                        END IF;
                    END
                    $$;
                    """
                )

                # CREATE DATABASE (cannot run in a DO block — requires autocommit)
                cur.execute(f'CREATE DATABASE "{db_name}";')
                cur.execute(f'REVOKE ALL ON DATABASE "{db_name}" FROM PUBLIC;')
                cur.execute(f'GRANT ALL ON DATABASE "{db_name}" TO "{role_name}";')
        finally:
            conn.close()

        # Connect to the new DB as admin and set search_path / grant schema usage
        tenant_conn = self._connect_to_db(db_name)
        try:
            with tenant_conn.cursor() as cur:
                cur.execute(f'GRANT ALL ON SCHEMA public TO "{role_name}";')
                cur.execute(f'ALTER DEFAULT PRIVILEGES GRANT ALL ON TABLES TO "{role_name}";')
            tenant_conn.commit()
        finally:
            tenant_conn.close()

        connection_uri = self._build_dsn(role_name, password, db_name)
        logger.info("Neon DB '%s' provisioned successfully", db_name)

        return ProvisionResult(
            db_name=db_name,
            username=role_name,
            password=password,
            connection_uri=connection_uri,
        )

    async def teardown(self, dataset_id: str) -> None:
        """Drop the tenant database and role."""
        db_name = _safe_identifier(dataset_id)
        role_name = f"{db_name}_role"

        logger.warning("Tearing down Neon DB '%s'", db_name)
        conn = self._admin_connect()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    f"""
                    SELECT pg_terminate_backend(pid)
                    FROM pg_stat_activity
                    WHERE datname = '{db_name}' AND pid <> pg_backend_pid();
                    """
                )
                cur.execute(f'DROP DATABASE IF EXISTS "{db_name}";')
                cur.execute(f'DROP ROLE IF EXISTS "{role_name}";')
        finally:
            conn.close()

    # ── Private helpers ───────────────────────────────────────────────────────

    def _admin_connect(self) -> psycopg2.extensions.connection:
        """Open an autocommit admin connection to the Neon cluster."""
        conn = psycopg2.connect(self._settings.neon_admin_dsn)
        conn.autocommit = True
        return conn

    def _connect_to_db(self, db_name: str) -> psycopg2.extensions.connection:
        """Open an admin connection to a specific database on the cluster."""
        # Build DSN by replacing the database component of the admin DSN
        import urllib.parse as up
        parsed = up.urlparse(self._settings.neon_admin_dsn)
        new_dsn = parsed._replace(path=f"/{db_name}").geturl()
        conn = psycopg2.connect(new_dsn)
        conn.autocommit = True
        return conn

    def _build_dsn(self, username: str, password: str, db_name: str) -> str:
        """Build a postgresql:// DSN for the scoped tenant role."""
        import urllib.parse as up
        host = self._settings.neon_host
        port = self._settings.neon_port
        safe_pwd = up.quote(password, safe="")
        # Neon requires sslmode=require
        return (
            f"postgresql://{username}:{safe_pwd}"
            f"@{host}:{port}/{db_name}?sslmode=require"
        )
