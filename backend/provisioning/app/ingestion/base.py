"""
app/ingestion/base.py
─────────────────────
Abstract Protocol for all ingesters.

An ingester accepts a file path and connection details, then loads the
data into the tenant database. It must be idempotent where possible.
"""

from __future__ import annotations

from pathlib import Path
from typing import Protocol, runtime_checkable

from app.provisioning.base import ProvisionResult


@runtime_checkable
class AbstractIngester(Protocol):
    """Protocol all ingester implementations must satisfy."""

    async def ingest(
        self,
        file_path: Path,
        provision: ProvisionResult,
    ) -> None:
        """
        Load *file_path* into the tenant database described by *provision*.

        Raises:
            IngestionError: on any unrecoverable error during loading.
        """
        ...


class IngestionError(Exception):
    """Raised when file ingestion fails."""
