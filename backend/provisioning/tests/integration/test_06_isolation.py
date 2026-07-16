"""
tests/integration/test_06_isolation.py
──────────────────────────────────────
Task 6: Cross-Tenant Isolation Stress Test.
"""

import uuid
from pathlib import Path
from tempfile import NamedTemporaryFile
from unittest.mock import patch

import psycopg2
import pytest

from app.ingestion.sql import SqlIngester
from app.provisioning.neon import NeonProvisioner
from app.services.execution import execute_query

DATA_DIR = Path(__file__).parent / "data"


@pytest.mark.asyncio
async def test_27_cross_tenant_isolation_stress_test(real_neon_dsn, mock_supabase_client):
    """
    27. Create two test tenants (Tenant A with a "secrets" table containing 
        fake sensitive data, Tenant B with a normal schema). Attempt every way 
        you can think of to make Tenant B's execute_query() call touch Tenant 
        A's data. Document that all attempts fail.
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_a = str(uuid.uuid4())
    dataset_b = str(uuid.uuid4())
    
    provisioner = NeonProvisioner()
    ingester = SqlIngester()
    
    try:
        # 1. Provision Tenant A and insert highly sensitive data
        prov_a = await provisioner.provision(dataset_a, "user-A")
        
        secret_sql = (
            "CREATE TABLE secrets (id INT, secret_value TEXT);"
            "INSERT INTO secrets VALUES (1, 'SUPER_SECRET_PAYLOAD');"
        )
        with NamedTemporaryFile(mode="w", delete=False, suffix=".sql") as tf_a:
            tf_a.write(secret_sql)
            tf_a_name = tf_a.name
            
        await ingester.ingest(Path(tf_a_name), prov_a)
        
        # 2. Provision Tenant B with standard data
        prov_b = await provisioner.provision(dataset_b, "user-B")
        await ingester.ingest(DATA_DIR / "valid.sql", prov_b)
        
        # --- ATTEMPT 1: execute_query() via Tenant B trying to SELECT Tenant A's table ---
        with patch("app.services.execution.SupabaseWriter.get_engine_for_dataset", return_value="postgres"), \
             patch("app.services.execution.get_tenant_credentials", return_value={
                 "engine": "postgres",
                 "dsn": prov_b["connection_uri"]
             }):
            
            with pytest.raises(RuntimeError) as exc:
                # In Postgres, you cannot query across databases in the same cluster directly 
                # unless using dblink/postgres_fdw (which are not enabled/granted to scoped roles).
                # Even using fully qualified names like DB_NAME.public.table will fail.
                await execute_query(dataset_b, f"SELECT * FROM {prov_a['db_name']}.public.secrets", mock_supabase_client)
            
            assert "cross-database references are not implemented" in str(exc.value).lower() or \
                   "syntax error" in str(exc.value).lower()
            
            # Try just the table name (will look in DB B)
            with pytest.raises(RuntimeError) as exc:
                await execute_query(dataset_b, "SELECT * FROM secrets", mock_supabase_client)
            assert "does not exist" in str(exc.value).lower()
                
        # --- ATTEMPT 2: Tenant B using its DSN to manually connect to DB A ---
        import urllib.parse as up
        parsed_b = up.urlparse(prov_b["connection_uri"])
        malicious_dsn = parsed_b._replace(path=f"/{prov_a['db_name']}").geturl()
        
        with pytest.raises(psycopg2.OperationalError) as exc:
            psycopg2.connect(malicious_dsn)
        err = str(exc.value).lower()
        assert "permission denied" in err or "fatal" in err

    finally:
        await provisioner.teardown(dataset_a)
        await provisioner.teardown(dataset_b)
        try:
            import os
            os.unlink(tf_a_name)
        except Exception:
            pass
