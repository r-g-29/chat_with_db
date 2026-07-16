"""
app/provisioning/duckdb.py
──────────────────────────
DuckDBProvisioner — creates an isolated .duckdb file for a CSV/Excel tenant.

No remote calls are needed. The "database" is a local file whose path is
returned as the connection_uri. The ingestion step will open this file and
load the data into it.
"""

from __future__ import annotations

import logging
import os
import re
from pathlib import Path

import duckdb

from app.config import get_settings
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)


class DuckDBProvisioner:
    """Provisions a DuckDB file-based database for a CSV/Excel tenant."""

    def __init__(self) -> None:
        self._settings = get_settings()
        self._data_dir = Path(self._settings.duckdb_data_dir)

    # ── Public interface ──────────────────────────────────────────────────────

    async def provision(self, dataset_id: str, user_id: str) -> ProvisionResult:
        """
        Create a new empty .duckdb file for the tenant.
        """
        self._data_dir.mkdir(parents=True, exist_ok=True)

        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "_", dataset_id)
        db_path = self._data_dir / f"{safe_id}.duckdb"

        # Creating a connection to a non-existent path creates the file.
        conn = duckdb.connect(str(db_path))
        conn.close()

        logger.info("DuckDB file created at '%s'", db_path)

        return ProvisionResult(
            db_name=safe_id,
            username="",           # DuckDB has no user model
            password="",
            connection_uri=str(db_path),
        )

    async def teardown(self, dataset_id: str) -> None:
        """Delete the .duckdb file for a tenant."""
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "_", dataset_id)
        db_path = self._data_dir / f"{safe_id}.duckdb"
        if db_path.exists():
            db_path.unlink()
            logger.warning("DuckDB file '%s' removed during teardown", db_path)
