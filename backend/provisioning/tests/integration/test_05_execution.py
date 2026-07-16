"""
tests/integration/test_05_execution.py
──────────────────────────────────────
Task 5: execute_query() tests.
"""

import uuid
from pathlib import Path
from unittest.mock import patch, AsyncMock

import pytest

from app.ingestion.sql import SqlIngester
from app.ingestion.csv import CsvIngester
from app.provisioning.neon import NeonProvisioner
from app.provisioning.duckdb import DuckDBProvisioner
from app.services.execution import execute_query

DATA_DIR = Path(__file__).parent / "data"


@pytest.mark.asyncio
async def test_20_execute_query_postgres(real_neon_dsn, mock_supabase_client):
    """
    20. Run a valid SELECT against a real tenant Postgres database → confirm 
        results come back in the normalized list-of-dicts shape.
    24. Run a query expected to return more than the row limit → confirm it's 
        truncated at the limit.
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_id = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    ingester = SqlIngester()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        await ingester.ingest(DATA_DIR / "valid.sql", provision_result)
        
        # We must mock get_tenant_credentials and get_engine_for_dataset 
        # since we aren't writing them to the mocked Supabase in this test.
        with patch("app.services.execution.SupabaseWriter.get_engine_for_dataset", return_value="postgres"), \
             patch("app.services.execution.get_tenant_credentials", return_value={
                 "engine": "postgres",
                 "dsn": provision_result["connection_uri"]
             }), \
             patch("app.services.execution.get_settings") as mock_settings:
            
            settings = mock_settings.return_value
            settings.query_timeout_seconds = 10
            settings.query_row_limit = 1  # Force truncation for Test 24
            
            results = await execute_query(dataset_id, "SELECT * FROM employees ORDER BY id", mock_supabase_client)
            
            assert isinstance(results, list)
            assert len(results) == 1  # Truncated by row_limit=1
            assert isinstance(results[0], dict)
            assert results[0]["name"] == "Alice"
            
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_22_execute_query_duckdb(mock_supabase_client):
    """
    22. Run a valid query against a DuckDB tenant dataset.
    """
    dataset_id = str(uuid.uuid4())
    provisioner = DuckDBProvisioner()
    ingester = CsvIngester()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        await ingester.ingest(DATA_DIR / "valid.csv", provision_result)
        
        with patch("app.services.execution.SupabaseWriter.get_engine_for_dataset", return_value="duckdb"), \
             patch("app.services.execution.get_tenant_credentials", return_value={
                 "engine": "duckdb",
                 "dsn": provision_result["connection_uri"]
             }), \
             patch("app.services.execution.get_settings") as mock_settings:
            
            settings = mock_settings.return_value
            settings.query_row_limit = 1000
            
            results = await execute_query(dataset_id, "SELECT name, salary FROM valid ORDER BY id", mock_supabase_client)
            
            assert isinstance(results, list)
            assert len(results) == 3
            assert results[0]["name"] == "Alice"
            assert results[0]["salary"] == 120000
            
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_23_execute_query_timeout(real_neon_dsn, mock_supabase_client):
    """
    23. Run a deliberately slow/expensive query (pg_sleep) → confirm the timeout 
        guard actually kills it rather than hanging.
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_id = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        
        with patch("app.services.execution.SupabaseWriter.get_engine_for_dataset", return_value="postgres"), \
             patch("app.services.execution.get_tenant_credentials", return_value={
                 "engine": "postgres",
                 "dsn": provision_result["connection_uri"]
             }), \
             patch("app.services.execution.get_settings") as mock_settings:
            
            settings = mock_settings.return_value
            settings.query_timeout_seconds = 1  # 1 second timeout
            settings.query_row_limit = 1000
            
            with pytest.raises(RuntimeError) as exc:
                # pg_sleep(3) will exceed the 1 second timeout
                await execute_query(dataset_id, "SELECT pg_sleep(3)", mock_supabase_client)
                
            assert "statement timeout" in str(exc.value)
            
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_25_execute_query_missing_dataset(mock_supabase_client):
    """
    25. Run a query against a dataset_id that doesn't exist → should return the 
        consistent error shape, not crash.
    """
    with patch("app.services.execution.SupabaseWriter.get_engine_for_dataset", return_value=None):
        with pytest.raises(ValueError, match="not found"):
            await execute_query("nonexistent-dataset", "SELECT 1", mock_supabase_client)


@pytest.mark.asyncio
async def test_26_execute_query_connection_failure(mock_supabase_client):
    """
    26. Simulate a connection failure (wrong credentials) → confirm it 
        returns a clear error shape rather than an unhandled exception.
    """
    with patch("app.services.execution.SupabaseWriter.get_engine_for_dataset", return_value="postgres"), \
         patch("app.services.execution.get_tenant_credentials", return_value={
             "engine": "postgres",
             "dsn": "postgresql://invalid_user:bad_pass@localhost/db1"
         }), \
         patch("app.services.execution.get_settings") as mock_settings:
        
        settings = mock_settings.return_value
        settings.query_timeout_seconds = 1
        settings.query_row_limit = 1000
        
        with pytest.raises(RuntimeError) as exc:
            await execute_query("ds-123", "SELECT 1", mock_supabase_client)
            
        assert "execution failed" in str(exc.value)
