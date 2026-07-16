"""
tests/test_introspection_postgres.py
─────────────────────────────────────
Unit tests for PostgresIntrospector with mocked psycopg2 connections.
"""

from __future__ import annotations

from unittest.mock import MagicMock, patch, call

import pytest

from app.introspection.postgres import PostgresIntrospector
from app.models.schema_meta import SchemaMetaResponse
from app.provisioning.base import ProvisionResult


def _make_provision() -> ProvisionResult:
    return ProvisionResult(
        db_name="t_testdb",
        username="role",
        password="pw",
        connection_uri="postgresql://role:pw@localhost/t_testdb",
    )


def _make_mock_conn(column_rows, pk_rows, fk_rows):
    """Build a mock psycopg2 connection whose cursor returns canned data."""
    mock_cursor = MagicMock()
    mock_cursor.__enter__ = MagicMock(return_value=mock_cursor)
    mock_cursor.__exit__ = MagicMock(return_value=False)

    # fetchall() call sequence mirrors _fetch_columns → _fetch_pks → _fetch_fks
    mock_cursor.fetchall.side_effect = [column_rows, pk_rows, fk_rows]

    mock_conn = MagicMock()
    mock_conn.cursor.return_value = mock_cursor
    return mock_conn


@pytest.mark.asyncio
async def test_introspect_returns_schema_meta_response():
    """
    Full introspection flow: verify columns, primary keys, and foreign keys
    are correctly assembled into a SchemaMetaResponse.
    """
    # ── Canned DB responses ───────────────────────────────────────────────────
    column_rows = [
        # table_name, column_name, data_type, is_nullable, ordinal_position
        {"table_name": "customers", "column_name": "id",    "data_type": "integer", "is_nullable": "NO",  "ordinal_position": 1},
        {"table_name": "customers", "column_name": "email", "data_type": "text",    "is_nullable": "YES", "ordinal_position": 2},
        {"table_name": "orders",    "column_name": "id",    "data_type": "integer", "is_nullable": "NO",  "ordinal_position": 1},
        {"table_name": "orders",    "column_name": "cust_id","data_type": "integer","is_nullable": "YES", "ordinal_position": 2},
    ]
    pk_rows = [
        ("customers", "id"),
        ("orders", "id"),
    ]
    fk_rows = [
        # from_table, from_col, to_table, to_col
        ("orders", "cust_id", "customers", "id"),
    ]

    mock_conn = _make_mock_conn(column_rows, pk_rows, fk_rows)

    with patch("app.introspection.postgres.psycopg2.connect", return_value=mock_conn):
        introspector = PostgresIntrospector()
        result = await introspector.introspect("dataset-1", _make_provision())

    assert isinstance(result, SchemaMetaResponse)
    assert result.engine == "postgres"
    assert result.dataset_id == "dataset-1"

    table_names = [t.name for t in result.tables]
    assert "customers" in table_names
    assert "orders" in table_names

    # Verify primary key flag
    customers = next(t for t in result.tables if t.name == "customers")
    id_col = next(c for c in customers.columns if c.name == "id")
    assert id_col.primary_key is True

    email_col = next(c for c in customers.columns if c.name == "email")
    assert email_col.primary_key is False

    # Verify foreign key
    orders = next(t for t in result.tables if t.name == "orders")
    assert len(orders.foreign_keys) == 1
    fk = orders.foreign_keys[0]
    assert fk.column == "cust_id"
    assert fk.references_table == "customers"
    assert fk.references_column == "id"


@pytest.mark.asyncio
async def test_introspect_empty_database_returns_empty_tables():
    """An empty database should return an empty tables list."""
    mock_conn = _make_mock_conn([], [], [])

    with patch("app.introspection.postgres.psycopg2.connect", return_value=mock_conn):
        introspector = PostgresIntrospector()
        result = await introspector.introspect("dataset-empty", _make_provision())

    assert result.tables == []
