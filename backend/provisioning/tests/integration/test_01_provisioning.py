"""
tests/integration/test_01_provisioning.py
─────────────────────────────────────────
Task 1: Provisioning & Isolation tests.
"""

import uuid
from unittest.mock import AsyncMock, patch

import psycopg2
import pytest

from app.provisioning.neon import NeonProvisioner
from app.provisioning.mongo import MongoAtlasProvisioner


@pytest.mark.asyncio
async def test_01_neon_provision_and_connect(real_neon_dsn):
    """
    1. Provision a new tenant database on Neon → confirm CREATE DATABASE + 
       CREATE USER + GRANT succeeded, and the scoped role can connect using its 
       own credentials
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_id = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    
    try:
        # Act
        result = await provisioner.provision(dataset_id, "user-123")
        
        # Assert returned connection details
        assert "connection_uri" in result
        assert "db_name" in result
        
        # Assert we can connect with the returned DSN
        conn = psycopg2.connect(result["connection_uri"])
        with conn.cursor() as cur:
            cur.execute("SELECT current_user, current_database();")
            row = cur.fetchone()
            assert row[0] == result["username"]
            assert row[1] == result["db_name"]
        conn.close()
        
    finally:
        # Cleanup
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_02_neon_cross_tenant_isolation(real_neon_dsn):
    """
    2. Confirm the scoped role CANNOT see or query any other existing tenant's 
       database.
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_a = str(uuid.uuid4())
    dataset_b = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    
    try:
        result_a = await provisioner.provision(dataset_a, "user-123")
        result_b = await provisioner.provision(dataset_b, "user-456")
        
        # Take Tenant A's DSN, but change the database name to Tenant B's
        # This simulates Tenant A maliciously trying to connect to Tenant B's DB
        import urllib.parse as up
        parsed_a = up.urlparse(result_a["connection_uri"])
        malicious_dsn = parsed_a._replace(path=f"/{result_b['db_name']}").geturl()
        
        # Assert connection is rejected
        with pytest.raises(psycopg2.OperationalError) as exc:
            psycopg2.connect(malicious_dsn)
            
        # Error should be about permissions or DB not existing for that user
        err = str(exc.value).lower()
        assert "permission denied" in err or "fatal" in err
        
    finally:
        await provisioner.teardown(dataset_a)
        await provisioner.teardown(dataset_b)


@pytest.mark.asyncio
async def test_03_mongo_cross_tenant_isolation(real_mongo_uri):
    """
    3. Provision a new tenant database on MongoDB Atlas → same cross-tenant 
       isolation check.
    """
    if not real_mongo_uri:
        pytest.skip("MONGO_ADMIN_URI not set (requires Atlas API keys too)")
        
    from pymongo import MongoClient
    from pymongo.errors import OperationFailure

    dataset_a = str(uuid.uuid4())
    dataset_b = str(uuid.uuid4())
    provisioner = MongoAtlasProvisioner()
    
    try:
        result_a = await provisioner.provision(dataset_a, "user-123")
        result_b = await provisioner.provision(dataset_b, "user-456")
        
        # Connect using Tenant A's credentials
        client_a = MongoClient(result_a["connection_uri"])
        
        # Try to read from Tenant B's database
        db_b = client_a[result_b["db_name"]]
        
        with pytest.raises(OperationFailure):
            # This should fail with an auth error (unauthorized to execute command)
            db_b.list_collection_names()
            
        client_a.close()
        
    finally:
        await provisioner.teardown(dataset_a)
        await provisioner.teardown(dataset_b)


@pytest.mark.asyncio
async def test_04_neon_duplicate_provisioning(real_neon_dsn):
    """
    4. Attempt provisioning with a duplicate/already-used dataset_id → should 
       fail gracefully, not silently overwrite.
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_id = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    
    try:
        await provisioner.provision(dataset_id, "user-123")
        
        # Attempt again
        with pytest.raises(Exception) as exc:
            await provisioner.provision(dataset_id, "user-123")
            
        # Depending on implementation, it might be a Postgres DuplicateDatabase error
        assert "already exists" in str(exc.value).lower()
        
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_05_provisioning_failure_midway_updates_status(mock_supabase_client):
    """
    5. Simulate a provisioning failure mid-way → confirm status gets set to "failed" 
       in Supabase, not left stuck on "processing".
    """
    from app.services.dataset_service import run_pipeline
    from pathlib import Path
    
    dataset_id = "test-fail-123"
    
    # Mock the Neon provisioner to crash inside run_pipeline
    with patch("app.services.dataset_service.NeonProvisioner") as mock_prov:
        mock_instance = mock_prov.return_value
        mock_instance.provision = AsyncMock(side_effect=RuntimeError("Simulated network drop mid-way"))
        
        await run_pipeline(
            dataset_id=dataset_id,
            user_id="u1",
            db_type="sql",
            file_path=Path("fake.sql"),
            supabase=mock_supabase_client
        )
        
        # Verify mark_dataset_failed was called on the Supabase client
        # writer.mark_dataset_failed does: 
        # await self._client.table("datasets").update({"status": "failed", ...}).eq("dataset_id", dataset_id).execute()
        
        # Let's inspect the mocked calls on mock_supabase_client.table("datasets").update
        update_calls = mock_supabase_client.table().update.call_args_list
        assert any(
            "failed" == call[0][0].get("status") 
            for call in update_calls
        ), "Expected dataset status to be updated to 'failed'"
