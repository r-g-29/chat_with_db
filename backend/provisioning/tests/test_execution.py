"""
tests/test_execution.py
───────────────────────
Unit tests for the execution service.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.services.execution import execute_query
from app.services.credentials import TenantCredentials


@pytest.fixture
def mock_creds() -> TenantCredentials:
    return {
        "engine": "postgres",
        "host": "localhost",
        "port": 5432,
        "db_name": "db1",
        "username": "user1",
        "password": "pwd",
        "dsn": "postgresql://user1:pwd@localhost/db1",
    }


@pytest.mark.asyncio
async def test_execute_query_postgres_success(mock_creds):
    mock_supabase = AsyncMock()
    
    mock_writer = MagicMock()
    mock_writer.get_engine_for_dataset = AsyncMock(return_value="postgres")

    mock_cursor = MagicMock()
    mock_cursor.__enter__ = MagicMock(return_value=mock_cursor)
    mock_cursor.__exit__ = MagicMock(return_value=False)
    mock_cursor.description = True  # simulate SELECT
    mock_cursor.fetchall.return_value = [{"id": 1, "name": "Alice"}]
    
    mock_conn = MagicMock()
    mock_conn.cursor.return_value = mock_cursor

    with (
        patch("app.services.execution.SupabaseWriter", return_value=mock_writer),
        patch("app.services.execution.get_tenant_credentials", new_callable=AsyncMock) as mock_get_creds,
        patch("app.services.execution.psycopg2.connect", return_value=mock_conn),
        patch("app.services.execution.get_settings") as mock_settings
    ):
        mock_get_creds.return_value = mock_creds
        settings = MagicMock()
        settings.query_timeout_seconds = 10
        settings.query_row_limit = 50
        mock_settings.return_value = settings
        
        result = await execute_query("ds-123", "SELECT * FROM users", mock_supabase)
        
        assert len(result) == 1
        assert result[0]["name"] == "Alice"
        
        # Verify row limit injection
        execute_args = mock_cursor.execute.call_args_list
        assert "SET statement_timeout = 10000" in execute_args[0][0][0]
        assert "LIMIT 50" in execute_args[1][0][0]


@pytest.mark.asyncio
async def test_execute_query_duckdb_success(mock_creds):
    mock_supabase = AsyncMock()
    
    mock_writer = MagicMock()
    mock_writer.get_engine_for_dataset = AsyncMock(return_value="duckdb")
    mock_creds["engine"] = "duckdb"
    mock_creds["dsn"] = "/path/to/db.duckdb"

    # fetchdf().to_dict() chain
    mock_df = MagicMock()
    mock_df.to_dict.return_value = [{"id": 2, "name": "Bob"}]
    
    mock_conn = MagicMock()
    mock_conn.execute.return_value.fetchdf.return_value = mock_df

    with (
        patch("app.services.execution.SupabaseWriter", return_value=mock_writer),
        patch("app.services.execution.get_tenant_credentials", new_callable=AsyncMock) as mock_get_creds,
        patch("app.services.execution.duckdb.connect", return_value=mock_conn),
        patch("app.services.execution.get_settings") as mock_settings
    ):
        mock_get_creds.return_value = mock_creds
        settings = MagicMock()
        settings.query_row_limit = 50
        mock_settings.return_value = settings
        
        result = await execute_query("ds-123", "SELECT * FROM users", mock_supabase)
        
        assert len(result) == 1
        assert result[0]["name"] == "Bob"
        
        execute_call = mock_conn.execute.call_args[0][0]
        assert "LIMIT 50" in execute_call


@pytest.mark.asyncio
async def test_execute_query_unsupported_engine(mock_creds):
    mock_supabase = AsyncMock()
    mock_writer = MagicMock()
    mock_writer.get_engine_for_dataset = AsyncMock(return_value="mysql")
    
    with (
        patch("app.services.execution.SupabaseWriter", return_value=mock_writer),
        patch("app.services.execution.get_tenant_credentials", new_callable=AsyncMock) as mock_get_creds,
    ):
        mock_creds["engine"] = "mysql"
        mock_get_creds.return_value = mock_creds
        
        with pytest.raises(ValueError, match="Unsupported engine: mysql"):
            await execute_query("ds-123", "SELECT *", mock_supabase)
