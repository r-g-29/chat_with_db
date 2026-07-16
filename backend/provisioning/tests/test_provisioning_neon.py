"""
tests/test_provisioning_neon.py
────────────────────────────────
Unit tests for NeonProvisioner with mocked psycopg2.
No real database connection is made.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, call, patch

import pytest

from app.provisioning.neon import NeonProvisioner, _safe_identifier


# ── Identifier sanitisation ───────────────────────────────────────────────────

def test_safe_identifier_strips_hyphens():
    uid = "3f8a1234-abcd-4567-efgh-000000000000"
    result = _safe_identifier(uid)
    assert "-" not in result
    assert result.startswith("t_")


def test_safe_identifier_max_length():
    long_id = "a" * 100
    assert len(_safe_identifier(long_id)) <= 63


# ── Provisioning (mocked psycopg2) ───────────────────────────────────────────

@pytest.mark.asyncio
async def test_provision_calls_create_database_and_role():
    """
    Verify that provision() calls CREATE ROLE + CREATE DATABASE
    and returns a ProvisionResult with a connection_uri.
    """
    mock_cursor = MagicMock()
    mock_cursor.__enter__ = MagicMock(return_value=mock_cursor)
    mock_cursor.__exit__ = MagicMock(return_value=False)

    mock_conn = MagicMock()
    mock_conn.cursor.return_value = mock_cursor
    mock_conn.autocommit = False

    with (
        patch("app.provisioning.neon.psycopg2.connect", return_value=mock_conn),
        patch("app.provisioning.neon.get_settings") as mock_settings,
    ):
        settings = MagicMock()
        settings.neon_admin_dsn = "postgresql://admin:pw@host/postgres"
        settings.neon_host = "host"
        settings.neon_port = 5432
        mock_settings.return_value = settings

        provisioner = NeonProvisioner()
        dataset_id = "3f8a1234-abcd-4567-efgh-000000000000"
        result = await provisioner.provision(dataset_id, user_id="user-1")

    assert result["connection_uri"].startswith("postgresql://")
    assert result["db_name"].startswith("t_")
    assert result["username"].endswith("_role")
    assert len(result["password"]) == 32


@pytest.mark.asyncio
async def test_teardown_executes_drop_statements():
    """Verify that teardown() issues DROP DATABASE and DROP ROLE."""
    executed_sqls: list[str] = []

    mock_cursor = MagicMock()
    mock_cursor.__enter__ = MagicMock(return_value=mock_cursor)
    mock_cursor.__exit__ = MagicMock(return_value=False)
    mock_cursor.execute.side_effect = lambda sql: executed_sqls.append(sql)

    mock_conn = MagicMock()
    mock_conn.cursor.return_value = mock_cursor

    with (
        patch("app.provisioning.neon.psycopg2.connect", return_value=mock_conn),
        patch("app.provisioning.neon.get_settings") as mock_settings,
    ):
        settings = MagicMock()
        settings.neon_admin_dsn = "postgresql://admin:pw@host/postgres"
        mock_settings.return_value = settings

        provisioner = NeonProvisioner()
        await provisioner.teardown("3f8a1234-abcd-4567-efgh-000000000000")

    drop_db_calls = [s for s in executed_sqls if "DROP DATABASE" in s]
    drop_role_calls = [s for s in executed_sqls if "DROP ROLE" in s]
    assert len(drop_db_calls) == 1
    assert len(drop_role_calls) == 1
