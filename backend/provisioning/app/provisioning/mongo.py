"""
app/provisioning/mongo.py
─────────────────────────
MongoAtlasProvisioner — provisions a scoped MongoDB Atlas database user.

Strategy (Atlas Administration API v2):
  1. Call POST /groups/{projectId}/databaseUsers with Digest Auth.
  2. The new user gets readWrite on the database named after dataset_id.
  3. Returns a ProvisionResult with the per-user MongoDB SRV URI.

Atlas docs reference:
  https://www.mongodb.com/docs/atlas/reference/api-resources-spec/v2/#tag/Database-Users/operation/createDatabaseUser

NOTE: Atlas users share a cluster but are scoped to a specific database,
giving per-tenant isolation at the data layer.
"""

from __future__ import annotations

import logging
import re
import secrets
import string

import httpx
from httpx import DigestAuth

from app.config import get_settings
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)

_ATLAS_API_BASE = "https://cloud.mongodb.com/api/atlas/v2"
_PWD_ALPHABET = string.ascii_letters + string.digits
_PWD_LENGTH = 32


def _safe_db_name(dataset_id: str) -> str:
    """Convert UUID to a safe MongoDB database name (no hyphens needed here)."""
    clean = re.sub(r"[^a-zA-Z0-9_]", "_", dataset_id)
    return f"t_{clean}"[:38]  # MongoDB DB names ≤ 38 chars on Atlas


def _generate_password() -> str:
    return "".join(secrets.choice(_PWD_ALPHABET) for _ in range(_PWD_LENGTH))


class MongoAtlasProvisioner:
    """
    Provisions a scoped MongoDB Atlas user for a single tenant database.

    One Atlas cluster is shared across all tenants; isolation is provided
    by per-user database-level role assignments.
    """

    def __init__(self) -> None:
        self._settings = get_settings()

    # ── Public interface ──────────────────────────────────────────────────────

    async def provision(self, dataset_id: str, user_id: str) -> ProvisionResult:
        """
        Create a scoped Atlas database user and return connection credentials.
        """
        db_name = _safe_db_name(dataset_id)
        username = f"u_{re.sub(r'[^a-zA-Z0-9]', '', dataset_id)}"[:64]
        password = _generate_password()

        logger.info(
            "Provisioning Atlas user '%s' with readWrite on db '%s'",
            username, db_name,
        )

        payload = {
            "databaseName": "admin",   # authentication database
            "username": username,
            "password": password,
            "roles": [
                {
                    "databaseName": db_name,
                    "roleName": "readWrite",
                }
            ],
            "scopes": [
                {
                    "name": self._settings.mongo_atlas_cluster_name,
                    "type": "CLUSTER",
                }
            ],
        }

        url = (
            f"{_ATLAS_API_BASE}/groups"
            f"/{self._settings.mongo_atlas_project_id}/databaseUsers"
        )

        async with httpx.AsyncClient() as client:
            response = await client.post(
                url,
                json=payload,
                auth=DigestAuth(
                    self._settings.mongo_atlas_public_key,
                    self._settings.mongo_atlas_private_key,
                ),
                headers={"Accept": "application/vnd.atlas.2023-01-01+json"},
                timeout=30.0,
            )
            response.raise_for_status()

        connection_uri = self._build_srv_uri(username, password, db_name)
        logger.info("Atlas user '%s' provisioned on db '%s'", username, db_name)

        return ProvisionResult(
            db_name=db_name,
            username=username,
            password=password,
            connection_uri=connection_uri,
        )

    async def teardown(self, dataset_id: str) -> None:
        """Delete the Atlas database user for a tenant."""
        username = f"u_{re.sub(r'[^a-zA-Z0-9]', '', dataset_id)}"[:64]
        url = (
            f"{_ATLAS_API_BASE}/groups"
            f"/{self._settings.mongo_atlas_project_id}/databaseUsers/admin/{username}"
        )
        async with httpx.AsyncClient() as client:
            resp = await client.delete(
                url,
                auth=DigestAuth(
                    self._settings.mongo_atlas_public_key,
                    self._settings.mongo_atlas_private_key,
                ),
                headers={"Accept": "application/vnd.atlas.2023-01-01+json"},
                timeout=30.0,
            )
            # 404 is acceptable (already deleted)
            if resp.status_code not in (200, 204, 404):
                resp.raise_for_status()

    # ── Private helpers ───────────────────────────────────────────────────────

    def _build_srv_uri(self, username: str, password: str, db_name: str) -> str:
        """
        Build a mongodb+srv:// URI scoped to the tenant database.
        The cluster hostname is extracted from the admin URI.
        """
        import urllib.parse as up
        safe_pwd = up.quote(password, safe="")
        # e.g. mongodb+srv://admin_user:pwd@cluster0.xxx.mongodb.net/
        parsed = up.urlparse(self._settings.mongo_admin_uri)
        host = parsed.hostname  # cluster0.xxx.mongodb.net
        return f"mongodb+srv://{username}:{safe_pwd}@{host}/{db_name}?authSource=admin"
