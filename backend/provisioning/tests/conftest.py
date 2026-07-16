"""
tests/conftest.py
─────────────────
Shared pytest fixtures.
"""

from __future__ import annotations

import asyncio
import uuid
from pathlib import Path
from typing import AsyncGenerator
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

from app.main import create_app
from app.provisioning.base import ProvisionResult


# ── Event loop ────────────────────────────────────────────────────────────────
@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


# ── App + HTTP clients ────────────────────────────────────────────────────────
@pytest.fixture(scope="session")
def app():
    return create_app()


@pytest.fixture(scope="session")
def sync_client(app):
    """Synchronous TestClient (useful for simple route tests)."""
    return TestClient(app, raise_server_exceptions=True)


@pytest_asyncio.fixture
async def async_client(app) -> AsyncGenerator[AsyncClient, None]:
    """Async HTTPX client for async route tests."""
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        yield client


# ── Fake ProvisionResult ──────────────────────────────────────────────────────
@pytest.fixture
def fake_provision() -> ProvisionResult:
    return ProvisionResult(
        db_name="t_testdb",
        username="t_testdb_role",
        password="supersecret",
        connection_uri="postgresql://t_testdb_role:supersecret@localhost:5432/t_testdb",
    )


# ── Sample data files ─────────────────────────────────────────────────────────
@pytest.fixture
def sample_sql_file(tmp_path: Path) -> Path:
    sql = """
    CREATE TABLE customers (
        id SERIAL PRIMARY KEY,
        email TEXT NOT NULL
    );
    INSERT INTO customers (email) VALUES ('alice@example.com');
    INSERT INTO customers (email) VALUES ('bob@example.com');
    """
    f = tmp_path / "sample.sql"
    f.write_text(sql)
    return f


@pytest.fixture
def sample_csv_file(tmp_path: Path) -> Path:
    csv_content = "id,name,score\n1,Alice,95\n2,Bob,87\n3,Carol,91\n"
    f = tmp_path / "sample.csv"
    f.write_text(csv_content)
    return f


@pytest.fixture
def sample_mongo_json_file(tmp_path: Path) -> Path:
    import json
    data = {
        "users": [
            {"_id": "1", "name": "Alice", "email": "alice@example.com"},
            {"_id": "2", "name": "Bob",   "email": "bob@example.com"},
        ]
    }
    f = tmp_path / "sample.json"
    f.write_text(json.dumps(data))
    return f
