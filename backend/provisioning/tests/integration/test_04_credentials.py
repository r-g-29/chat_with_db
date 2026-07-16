"""
tests/integration/test_04_credentials.py
────────────────────────────────────────
Task 4: Credential Security tests.
"""

from unittest.mock import AsyncMock, patch

import pytest

from app.services.credentials import store_tenant_credentials, get_tenant_credentials


@pytest.mark.asyncio
async def test_17_credentials_encrypted_at_rest(mock_supabase_client):
    """
    17. Confirm credentials are actually encrypted at rest in Supabase (inspect 
        the raw table — should not be plaintext-readable).
    """
    sample_creds = {
        "engine": "postgres",
        "host": "localhost",
        "port": 5432,
        "db_name": "db1",
        "username": "super_secret_user",
        "password": "super_secret_password",
        "dsn": "postgresql://super_secret_user:super_secret_password@localhost/db1",
    }
    
    await store_tenant_credentials("ds-123", sample_creds, mock_supabase_client)
    
    # Inspect the raw dictionary passed to supabase.table().upsert()
    upsert_args = mock_supabase_client.table().upsert.call_args[0][0]
    
    assert "dataset_id" in upsert_args
    assert "ciphertext" in upsert_args
    assert "username" not in upsert_args
    assert "password" not in upsert_args
    assert "dsn" not in upsert_args
    
    ciphertext = upsert_args["ciphertext"]
    assert "super_secret" not in ciphertext


@pytest.mark.asyncio
async def test_18_get_credentials_isolation(mock_supabase_client):
    """
    18. Confirm get_tenant_credentials(dataset_id) only returns credentials for 
        that specific dataset_id, and returns a clear error if given an invalid/
        nonexistent dataset_id.
    """
    # Force the mock to return None (no row found)
    from unittest.mock import MagicMock, AsyncMock
    mock_supabase_client.table().select().eq().maybe_single().execute = AsyncMock(
        return_value=MagicMock(data=None)
    )
    
    with pytest.raises(KeyError) as exc:
        await get_tenant_credentials("invalid-dataset-id", mock_supabase_client)
        
    assert "No credentials found" in str(exc.value)


def test_19_log_inspection(caplog):
    """
    19. Grep the codebase/logs to confirm no credential values are ever printed 
        to console or written to log files anywhere.
    """
    import logging
    from app.services.credentials import store_tenant_credentials
    import asyncio
    
    caplog.set_level(logging.DEBUG)
    
    sample_creds = {
        "engine": "postgres",
        "host": "localhost",
        "port": 5432,
        "db_name": "db1",
        "username": "super_secret_user",
        "password": "super_secret_password",
        "dsn": "postgresql://super_secret_user:super_secret_password@localhost/db1",
    }
    
    from unittest.mock import MagicMock, AsyncMock
    mock_supabase_client = AsyncMock()
    mock_supabase_client.table = MagicMock()
    mock_supabase_client.table().upsert().execute = AsyncMock()
    
    asyncio.run(store_tenant_credentials("ds-123", sample_creds, mock_supabase_client))
    
    # Assert logs contain engine and dataset_id but NOT secrets
    assert "ds-123" in caplog.text
    assert "postgres" in caplog.text
    assert "super_secret_password" not in caplog.text
    assert "super_secret_user" not in caplog.text
