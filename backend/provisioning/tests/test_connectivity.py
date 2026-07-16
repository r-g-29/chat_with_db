"""
tests/test_connectivity.py
---------------------------
Smoke-test every credential in .env by making a real connection to each service.
Run: py -m pytest tests/test_connectivity.py -v -s
"""

import os
import sys

import pytest

# -- Load .env before anything else ----------------------------------------
from dotenv import load_dotenv
load_dotenv(override=True)

from app.config import get_settings

settings = get_settings()


# ===========================================================================
# 1. Neon Postgres
# ===========================================================================

def test_neon_postgres_connection():
    """Verify NEON_ADMIN_DSN connects and can run a basic query."""
    import psycopg2

    dsn = settings.neon_admin_dsn
    assert dsn, "NEON_ADMIN_DSN is empty"

    conn = psycopg2.connect(dsn)
    conn.autocommit = True
    with conn.cursor() as cur:
        cur.execute("SELECT version();")
        version = cur.fetchone()[0]
        print(f"\n  [OK] Neon Postgres connected -- {version[:60]}...")
        assert "PostgreSQL" in version

        cur.execute("SELECT current_user, current_database();")
        user, db = cur.fetchone()
        print(f"  [OK] Connected as '{user}' to database '{db}'")

        # Verify CREATE DATABASE privilege
        cur.execute("SELECT has_database_privilege(current_user, current_database(), 'CREATE');")
        can_create = cur.fetchone()[0]
        print(f"  [OK] Has CREATE privilege: {can_create}")
    conn.close()


# ===========================================================================
# 2. MongoDB Atlas -- Direct Connection (Admin URI)
# ===========================================================================

def test_mongo_admin_uri_connection():
    """Verify MONGO_ADMIN_URI can connect and ping the cluster."""
    from pymongo import MongoClient
    from pymongo.errors import ConnectionFailure

    uri = settings.mongo_admin_uri
    assert uri, "MONGO_ADMIN_URI is empty"

    client = MongoClient(uri, serverSelectionTimeoutMS=10000)
    try:
        result = client.admin.command("ping")
        assert result.get("ok") == 1.0
        print("\n  [OK] MongoDB Atlas ping successful")

        # List existing databases
        db_names = client.list_database_names()
        print(f"  [OK] Accessible databases: {db_names[:5]}{'...' if len(db_names) > 5 else ''}")
    except ConnectionFailure as e:
        pytest.fail(f"MongoDB connection failed: {e}")
    finally:
        client.close()


# ===========================================================================
# 3. MongoDB Atlas -- Management API (Digest Auth)
# ===========================================================================

def test_mongo_atlas_api_authentication():
    """Verify Atlas API keys can authenticate and reach the project."""
    import httpx

    pub = settings.mongo_atlas_public_key
    priv = settings.mongo_atlas_private_key
    project_id = settings.mongo_atlas_project_id

    assert pub, "MONGO_ATLAS_PUBLIC_KEY is empty"
    assert priv, "MONGO_ATLAS_PRIVATE_KEY is empty"
    assert project_id, "MONGO_ATLAS_PROJECT_ID is empty"

    url = f"https://cloud.mongodb.com/api/atlas/v2/groups/{project_id}/clusters"
    headers = {"Accept": "application/vnd.atlas.2023-01-01+json"}
    resp = httpx.get(url, auth=httpx.DigestAuth(pub, priv), headers=headers, timeout=15)

    print(f"\n  Atlas API response status: {resp.status_code}")

    if resp.status_code == 200:
        data = resp.json()
        clusters = [c["name"] for c in data.get("results", [])]
        print(f"  [OK] Atlas API authenticated -- clusters: {clusters}")
        assert settings.mongo_atlas_cluster_name in clusters, \
            f"Cluster '{settings.mongo_atlas_cluster_name}' not found in {clusters}"
        print(f"  [OK] Cluster '{settings.mongo_atlas_cluster_name}' confirmed")
    elif resp.status_code == 401:
        pytest.fail("Atlas API returned 401 Unauthorized -- check public/private keys")
    elif resp.status_code == 403:
        pytest.fail("Atlas API returned 403 Forbidden -- API key lacks required role")
    else:
        pytest.fail(f"Atlas API returned unexpected status {resp.status_code}: {resp.text[:200]}")


# ===========================================================================
# 4. Supabase -- REST API Connection
# ===========================================================================

def test_supabase_connection():
    """Verify Supabase URL + service key can reach the REST API."""
    import httpx

    url = settings.supabase_url
    key = settings.supabase_service_key

    assert url, "SUPABASE_URL is empty"
    assert key, "SUPABASE_SERVICE_KEY is empty"

    # Hit the REST endpoint to list tables (any table)
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
    }
    resp = httpx.get(f"{url}/rest/v1/", headers=headers, timeout=10)

    print(f"\n  Supabase REST response status: {resp.status_code}")

    if resp.status_code == 200:
        print(f"  [OK] Supabase REST API reachable -- got valid response")
    elif resp.status_code == 401:
        pytest.fail("Supabase returned 401 -- check SUPABASE_SERVICE_KEY")
    else:
        # Even a 404 means we reached Supabase and authenticated
        if resp.status_code < 500:
            print(f"  [OK] Supabase reachable (status {resp.status_code} -- might just mean no tables exposed yet)")
        else:
            pytest.fail(f"Supabase returned {resp.status_code}: {resp.text[:200]}")


# ===========================================================================
# 5. Encryption Key -- Valid Fernet Key
# ===========================================================================

def test_encryption_key_valid():
    """Verify ENCRYPTION_KEY is a valid Fernet key that can encrypt/decrypt."""
    from cryptography.fernet import Fernet, InvalidToken

    key = settings.encryption_key
    assert key, "ENCRYPTION_KEY is empty"

    try:
        f = Fernet(key.encode())
    except Exception as e:
        pytest.fail(f"ENCRYPTION_KEY is not a valid Fernet key: {e}")

    # Round-trip test
    plaintext = b"test-secret-payload"
    token = f.encrypt(plaintext)
    decrypted = f.decrypt(token)
    assert decrypted == plaintext
    print(f"\n  [OK] Fernet key is valid -- encrypt/decrypt round-trip passed")
    print(f"  [OK] Key prefix: {key[:8]}...")


# ===========================================================================
# 6. DuckDB -- Local File System
# ===========================================================================

def test_duckdb_local_storage():
    """Verify DuckDB can create and query a file in DUCKDB_DATA_DIR."""
    import duckdb
    from pathlib import Path

    data_dir = Path(settings.duckdb_data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)

    test_path = data_dir / "_connectivity_test.duckdb"
    try:
        conn = duckdb.connect(str(test_path))
        conn.execute("CREATE TABLE test_table (id INT, value TEXT);")
        conn.execute("INSERT INTO test_table VALUES (1, 'hello');")
        result = conn.execute("SELECT * FROM test_table;").fetchone()
        assert result == (1, "hello")
        conn.close()
        print(f"\n  [OK] DuckDB read/write works at '{data_dir}'")
    finally:
        if test_path.exists():
            test_path.unlink()
            print(f"  [OK] Cleanup: test file removed")
