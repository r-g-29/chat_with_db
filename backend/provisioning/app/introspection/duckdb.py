"""
app/introspection/duckdb.py
────────────────────────────
DuckDBIntrospector — introspects a DuckDB tenant database.

DuckDB exposes information_schema.columns (since v0.8), which gives us
table names, column names, and data types. There is no FK concept in
DuckDB, so foreign_keys will always be empty.

Returns a SchemaMetaResponse matching the API contract.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from pathlib import Path

import duckdb

from app.models.schema_meta import (
    ColumnMeta,
    SchemaMetaResponse,
    TableMeta,
)
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)


class DuckDBIntrospector:
    """Introspects a DuckDB file database and builds SchemaMetaResponse."""

    async def introspect(
        self, dataset_id: str, provision: ProvisionResult
    ) -> SchemaMetaResponse:
        """
        Open the DuckDB file at provision.connection_uri and extract schema.
        """
        db_path = provision["connection_uri"]
        logger.info("Introspecting DuckDB schema for dataset %s at '%s'", dataset_id, db_path)

        conn = duckdb.connect(db_path, read_only=True)
        try:
            rows = conn.execute(
                """
                SELECT
                    table_name,
                    column_name,
                    data_type,
                    is_nullable,
                    ordinal_position
                FROM information_schema.columns
                WHERE table_schema = 'main'
                ORDER BY table_name, ordinal_position;
                """
            ).fetchall()

            # Fetch primary key info from DuckDB PRAGMA
            pk_info = self._fetch_primary_keys(conn)

        finally:
            conn.close()

        columns_by_table: dict[str, list] = defaultdict(list)
        for table_name, col_name, data_type, is_nullable, _ in rows:
            columns_by_table[table_name].append(
                (col_name, data_type, is_nullable)
            )

        tables: list[TableMeta] = []
        for table_name, cols in sorted(columns_by_table.items()):
            pk_set = pk_info.get(table_name, set())
            columns = [
                ColumnMeta(
                    name=col_name,
                    type=data_type,
                    primary_key=col_name in pk_set,
                    nullable=is_nullable == "YES",
                )
                for col_name, data_type, is_nullable in cols
            ]
            tables.append(TableMeta(name=table_name, columns=columns, foreign_keys=[]))

        return SchemaMetaResponse(dataset_id=dataset_id, engine="duckdb", tables=tables)

    # ── Private helpers ───────────────────────────────────────────────────────

    def _fetch_primary_keys(
        self, conn: duckdb.DuckDBPyConnection
    ) -> dict[str, set[str]]:
        """
        Extract primary key columns from DuckDB using PRAGMA table_info().

        DuckDB PRAGMA table_info() returns:
          cid | name | type | notnull | dflt_value | pk
        pk > 0 means the column is part of the primary key.
        """
        result: dict[str, set[str]] = {}

        # Get table list first
        tables = conn.execute(
            "SELECT table_name FROM information_schema.tables WHERE table_schema='main';"
        ).fetchall()

        for (table_name,) in tables:
            pragma_rows = conn.execute(
                f'PRAGMA table_info("{table_name}");'
            ).fetchall()
            pk_cols = {row[1] for row in pragma_rows if row[5] > 0}  # row[5] = pk
            if pk_cols:
                result[table_name] = pk_cols

        return result
