"""
app/introspection/postgres.py
──────────────────────────────
PostgresIntrospector — introspects schema from a Neon (Postgres) tenant DB.

Queries:
  - information_schema.columns        → tables + columns + types + nullable
  - information_schema.key_column_usage + table_constraints → primary keys
  - information_schema.referential_constraints + key_column_usage → foreign keys

Returns a SchemaMetaResponse matching the API contract.
"""

from __future__ import annotations

import logging
from collections import defaultdict

import psycopg2
import psycopg2.extras

from app.models.schema_meta import (
    ColumnMeta,
    ForeignKeyMeta,
    SchemaMetaResponse,
    TableMeta,
)
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)


class PostgresIntrospector:
    """Introspects a Postgres tenant database and builds SchemaMetaResponse."""

    async def introspect(
        self, dataset_id: str, provision: ProvisionResult
    ) -> SchemaMetaResponse:
        """
        Connect to the tenant Postgres DB and extract full schema metadata.
        """
        logger.info("Introspecting Postgres schema for dataset %s", dataset_id)

        conn = psycopg2.connect(provision["connection_uri"])
        try:
            columns_by_table = self._fetch_columns(conn)
            primary_keys = self._fetch_primary_keys(conn)
            foreign_keys = self._fetch_foreign_keys(conn)
        finally:
            conn.close()

        tables: list[TableMeta] = []
        for table_name, cols in sorted(columns_by_table.items()):
            pk_set = primary_keys.get(table_name, set())
            columns = [
                ColumnMeta(
                    name=col["column_name"],
                    type=col["data_type"],
                    primary_key=col["column_name"] in pk_set,
                    nullable=col["is_nullable"] == "YES",
                )
                for col in cols
            ]
            fks = foreign_keys.get(table_name, [])
            tables.append(TableMeta(name=table_name, columns=columns, foreign_keys=fks))

        return SchemaMetaResponse(dataset_id=dataset_id, engine="postgres", tables=tables)

    # ── Private helpers ───────────────────────────────────────────────────────

    def _fetch_columns(
        self, conn: psycopg2.extensions.connection
    ) -> dict[str, list[dict]]:
        """Return {table_name: [column_row, ...]} for all user tables."""
        query = """
            SELECT
                table_name,
                column_name,
                data_type,
                is_nullable,
                ordinal_position
            FROM information_schema.columns
            WHERE table_schema = 'public'
            ORDER BY table_name, ordinal_position;
        """
        with conn.cursor(cursor_factory=psycopg2.extras.DictCursor) as cur:
            cur.execute(query)
            rows = cur.fetchall()

        result: dict[str, list] = defaultdict(list)
        for row in rows:
            result[row["table_name"]].append(dict(row))
        return result

    def _fetch_primary_keys(
        self, conn: psycopg2.extensions.connection
    ) -> dict[str, set[str]]:
        """Return {table_name: {pk_column_names}} for all primary key constraints."""
        query = """
            SELECT
                tc.table_name,
                kcu.column_name
            FROM information_schema.table_constraints AS tc
            JOIN information_schema.key_column_usage AS kcu
                ON tc.constraint_name = kcu.constraint_name
               AND tc.table_schema    = kcu.table_schema
            WHERE tc.constraint_type = 'PRIMARY KEY'
              AND tc.table_schema    = 'public';
        """
        with conn.cursor() as cur:
            cur.execute(query)
            rows = cur.fetchall()

        result: dict[str, set[str]] = defaultdict(set)
        for table_name, column_name in rows:
            result[table_name].add(column_name)
        return result

    def _fetch_foreign_keys(
        self, conn: psycopg2.extensions.connection
    ) -> dict[str, list[ForeignKeyMeta]]:
        """Return {table_name: [ForeignKeyMeta, ...]} for all FK constraints."""
        query = """
            SELECT
                kcu.table_name          AS from_table,
                kcu.column_name         AS from_column,
                ccu.table_name          AS to_table,
                ccu.column_name         AS to_column
            FROM information_schema.referential_constraints AS rc
            JOIN information_schema.key_column_usage AS kcu
                ON rc.constraint_name     = kcu.constraint_name
               AND kcu.table_schema       = 'public'
            JOIN information_schema.constraint_column_usage AS ccu
                ON rc.unique_constraint_name = ccu.constraint_name
               AND ccu.table_schema          = 'public'
            ORDER BY from_table, from_column;
        """
        with conn.cursor() as cur:
            cur.execute(query)
            rows = cur.fetchall()

        result: dict[str, list[ForeignKeyMeta]] = defaultdict(list)
        for from_table, from_col, to_table, to_col in rows:
            result[from_table].append(
                ForeignKeyMeta(
                    column=from_col,
                    references_table=to_table,
                    references_column=to_col,
                )
            )
        return result
