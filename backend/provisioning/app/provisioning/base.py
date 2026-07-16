"""
app/provisioning/base.py
────────────────────────
Abstract base / Protocol for all database provisioners.

A provisioner is responsible for:
  1. Creating an isolated database / user for a tenant.
  2. Returning the scoped credentials needed to connect to that database.
  3. Tearing down the database when a dataset is deleted (future use).
"""

from __future__ import annotations

from typing import Protocol, TypedDict, runtime_checkable


class ProvisionResult(TypedDict):
    """Scoped credentials returned after provisioning."""
    db_name: str          # Logical database / collection-namespace name
    username: str         # Scoped role / Atlas user
    password: str         # Plaintext for now; store encrypted in prod
    connection_uri: str   # Full DSN / connection string for the tenant DB


@runtime_checkable
class AbstractProvisioner(Protocol):
    """Protocol that all provisioner implementations must satisfy."""

    async def provision(self, dataset_id: str, user_id: str) -> ProvisionResult:
        """
        Create an isolated database and scoped credentials for a tenant.

        Args:
            dataset_id: UUID string used as the database name and role prefix.
            user_id:    Supabase user UUID (used for audit / tagging).

        Returns:
            ProvisionResult with connection details.
        """
        ...

    async def teardown(self, dataset_id: str) -> None:
        """
        Drop the tenant database and scoped credentials.
        Called when a dataset is deleted.
        """
        ...
