"""
tests/integration/conftest.py
─────────────────────────────
Integration test fixtures.
"""

import os
from unittest.mock import AsyncMock

import pytest

from app.config import get_settings


@pytest.fixture(scope="session")
def real_neon_dsn() -> str | None:
    """Returns the Neon admin DSN if provided, else None."""
    dsn = os.getenv("NEON_ADMIN_DSN") or get_settings().neon_admin_dsn
    return dsn if dsn else None


@pytest.fixture(scope="session")
def real_mongo_uri() -> str | None:
    """Returns the Mongo admin URI if provided, else None."""
    uri = os.getenv("MONGO_ADMIN_URI") or get_settings().mongo_admin_uri
    return uri if uri else None


@pytest.fixture
def mock_supabase_client():
    """
    A heavily mocked Supabase client for integration tests where we
    want to verify DB behavior but don't have a real Supabase instance.
    """
    from unittest.mock import AsyncMock, MagicMock
    client = AsyncMock()
    
    # client.table() is synchronous and returns a builder
    table_mock = MagicMock()
    client.table = MagicMock(return_value=table_mock)
    
    # Provide a fake "upsert", "insert", "update" chain
    table_mock.insert.return_value.execute = AsyncMock()
    table_mock.update.return_value.eq.return_value.execute = AsyncMock()
    table_mock.upsert.return_value.execute = AsyncMock()
    
    # Fake credential fetch response
    table_mock.select.return_value.eq.return_value.maybe_single.return_value.execute = AsyncMock(
        return_value=MagicMock(data=None) # Tests will patch this when needed
    )
    return client


@pytest.fixture(scope="session", autouse=True)
def setup_encryption_key():
    """Ensure we have an encryption key for the credentials service during tests."""
    import cryptography.fernet
    os.environ["ENCRYPTION_KEY"] = cryptography.fernet.Fernet.generate_key().decode()
    # Force settings reload or override
    settings = get_settings()
    settings.encryption_key = os.environ["ENCRYPTION_KEY"]
