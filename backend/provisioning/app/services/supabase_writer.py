"""
app/services/supabase_writer.py
────────────────────────────────
Thin wrapper around the Supabase async client for all write operations
on the control-plane `datasets` and `schema_metadata` tables.

Credential storage has been moved to app/services/credentials.py which
handles Fernet encryption — no plaintext credentials are written here.
"""

from __future__ import annotations

import logging
from typing import Any

from supabase import AsyncClient

logger = logging.getLogger(__name__)


class SupabaseWriter:
    """Performs write operations on the Supabase control-plane tables."""

    def __init__(self, client: AsyncClient) -> None:
        self._client = client

    # ── datasets table ────────────────────────────────────────────────────────

    async def create_dataset_record(
        self,
        dataset_id: str,
        user_id: str,
        dataset_name: str,
        db_type: str,
        engine: str,
    ) -> None:
        """Insert a new `processing` row into the datasets table."""
        await self._client.table("datasets").insert(
            {
                "dataset_id": dataset_id,
                "user_id": user_id,
                "dataset_name": dataset_name,
                "db_type": db_type,
                "engine": engine,
                "status": "processing",
            }
        ).execute()
        logger.info("Created dataset record %s (status=processing)", dataset_id)

    async def mark_dataset_ready(self, dataset_id: str) -> None:
        """Transition dataset status to 'ready'."""
        await self._client.table("datasets").update(
            {"status": "ready"}
        ).eq("dataset_id", dataset_id).execute()
        logger.info("Dataset %s marked ready", dataset_id)

    async def mark_dataset_failed(self, dataset_id: str, error: str) -> None:
        """Transition dataset status to 'failed' and record the error message."""
        await self._client.table("datasets").update(
            {"status": "failed", "error_message": error[:2000]}
        ).eq("dataset_id", dataset_id).execute()
        # Log only the error string — never log credentials
        logger.error("Dataset %s marked failed: %s", dataset_id, error[:500])

    async def get_dataset(self, dataset_id: str, user_id: str) -> dict | None:
        """Fetch the full dataset record for ownership verification."""
        resp = (
            await self._client.table("datasets")
            .select("*")
            .eq("dataset_id", dataset_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        return resp.data

    async def delete_dataset(self, dataset_id: str, user_id: str) -> None:
        """Delete a dataset and all associated metadata."""
        await self._client.table("datasets").delete().eq(
            "dataset_id", dataset_id
        ).eq("user_id", user_id).execute()
        logger.info("Dataset %s deleted from Supabase", dataset_id)

    # ── schema_metadata table ─────────────────────────────────────────────────

    async def save_schema(
        self,
        dataset_id: str,
        schema_dict: dict[str, Any],
    ) -> None:
        """
        Upsert the introspected schema JSON into the schema_metadata table.

        Uses upsert so that re-ingestion overwrites the previous schema.
        """
        await self._client.table("schema_metadata").upsert(
            {"dataset_id": dataset_id, "schema": schema_dict}
        ).execute()
        logger.info("Schema metadata saved for dataset %s", dataset_id)

    # ── read helpers (used by the router + execution service) ─────────────────

    async def get_dataset_status(self, dataset_id: str, user_id: str) -> dict | None:
        """Fetch a single dataset row (status + error_message)."""
        resp = (
            await self._client.table("datasets")
            .select("dataset_id, status, error_message")
            .eq("dataset_id", dataset_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        return resp.data

    async def list_datasets(self, user_id: str) -> list[dict]:
        """Fetch all datasets for a user, ordered newest first."""
        resp = (
            await self._client.table("datasets")
            .select("dataset_id, dataset_name, db_type, status, created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
        return resp.data or []

    async def get_schema(self, dataset_id: str, user_id: str) -> dict | None:
        """Fetch the schema_metadata JSON for a dataset."""
        # Verify ownership via datasets table first
        ownership = (
            await self._client.table("datasets")
            .select("dataset_id")
            .eq("dataset_id", dataset_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        if not ownership.data:
            return None

        resp = (
            await self._client.table("schema_metadata")
            .select("schema")
            .eq("dataset_id", dataset_id)
            .maybe_single()
            .execute()
        )
        return resp.data["schema"] if resp.data else None

    async def get_engine_for_dataset(self, dataset_id: str) -> str | None:
        """
        Return the engine string ('postgres' | 'mongo' | 'duckdb') for a dataset.

        Used internally by execute_query() to pick the right DB driver without
        having to decrypt and return the full credentials prematurely.

        Returns None if the dataset does not exist.
        """
        resp = (
            await self._client.table("datasets")
            .select("engine")
            .eq("dataset_id", dataset_id)
            .maybe_single()
            .execute()
        )
        return resp.data["engine"] if resp.data else None
