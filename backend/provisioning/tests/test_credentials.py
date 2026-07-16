"""
tests/test_credentials.py
─────────────────────────
Unit tests for the Fernet-based credential encryption service.
"""

from __future__ import annotations

import json
from unittest.mock import AsyncMock, patch

import pytest
from cryptography.fernet import Fernet

from app.services.credentials import (
    TenantCredentials,
    _decrypt,
    _encrypt,
    get_tenant_credentials,
    store_tenant_credentials,
)


@pytest.fixture
def mock_fernet_key() -> str:
    # A valid 32-byte base64url-encoded key
    return Fernet.generate_key().decode()


@pytest.fixture
def sample_creds() -> TenantCredentials:
    return {
        "engine": "postgres",
        "host": "localhost",
        "port": 5432,
        "db_name": "db1",
        "username": "user1",
        "password": "pwd",
        "dsn": "postgresql://user1:pwd@localhost/db1",
    }


def test_encrypt_decrypt_roundtrip(mock_fernet_key, sample_creds):
    with patch("app.services.credentials.get_settings") as mock_settings:
        mock_settings.return_value.encryption_key = mock_fernet_key

        ciphertext = _encrypt(sample_creds)
        assert isinstance(ciphertext, str)
        assert ciphertext != json.dumps(sample_creds)

        decrypted = _decrypt(ciphertext)
        assert decrypted == sample_creds


def test_decrypt_invalid_token_raises_value_error(mock_fernet_key):
    with patch("app.services.credentials.get_settings") as mock_settings:
        mock_settings.return_value.encryption_key = mock_fernet_key
        with pytest.raises(ValueError, match="decryption failed"):
            _decrypt("this-is-not-a-valid-fernet-token")


@pytest.mark.asyncio
async def test_store_tenant_credentials(mock_fernet_key, sample_creds):
    mock_supabase = AsyncMock()
    mock_upsert = AsyncMock()
    mock_supabase.table.return_value.upsert.return_value.execute = mock_upsert

    with patch("app.services.credentials.get_settings") as mock_settings:
        mock_settings.return_value.encryption_key = mock_fernet_key

        await store_tenant_credentials("ds-123", sample_creds, mock_supabase)

        mock_supabase.table.assert_called_with("tenant_credentials")
        upsert_arg = mock_supabase.table.return_value.upsert.call_args[0][0]
        assert upsert_arg["dataset_id"] == "ds-123"
        assert "ciphertext" in upsert_arg

        # Verify ciphertext is valid
        decrypted = _decrypt(upsert_arg["ciphertext"])
        assert decrypted == sample_creds


@pytest.mark.asyncio
async def test_get_tenant_credentials(mock_fernet_key, sample_creds):
    with patch("app.services.credentials.get_settings") as mock_settings:
        mock_settings.return_value.encryption_key = mock_fernet_key

        valid_ciphertext = _encrypt(sample_creds)

        mock_supabase = AsyncMock()
        mock_resp = AsyncMock()
        mock_resp.data = {"ciphertext": valid_ciphertext}
        mock_supabase.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute = AsyncMock(return_value=mock_resp)

        creds = await get_tenant_credentials("ds-123", mock_supabase)
        assert creds == sample_creds


@pytest.mark.asyncio
async def test_get_tenant_credentials_missing_raises_keyerror():
    mock_supabase = AsyncMock()
    mock_resp = AsyncMock()
    mock_resp.data = None
    mock_supabase.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute = AsyncMock(return_value=mock_resp)

    with pytest.raises(KeyError):
        await get_tenant_credentials("ds-123", mock_supabase)
