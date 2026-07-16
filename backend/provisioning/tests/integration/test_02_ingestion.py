"""
tests/integration/test_02_ingestion.py
──────────────────────────────────────
Task 2: Ingestion Pipeline tests.
"""

import os
import uuid
from pathlib import Path
from tempfile import NamedTemporaryFile

import psycopg2
import pytest

from app.ingestion.base import IngestionError
from app.ingestion.csv import CsvIngester
from app.ingestion.sql import SqlIngester
from app.provisioning.duckdb import DuckDBProvisioner
from app.provisioning.neon import NeonProvisioner


DATA_DIR = Path(__file__).parent / "data"


@pytest.mark.asyncio
async def test_06_sql_ingestion_valid(real_neon_dsn):
    """
    6. Upload a valid SQL dump (schema + data) → confirm data is actually 
       queryable in the new Neon database.
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_id = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    ingester = SqlIngester()
    
    try:
        # Provision
        provision_result = await provisioner.provision(dataset_id, "user-123")
        
        # Ingest
        await ingester.ingest(DATA_DIR / "valid.sql", provision_result)
        
        # Verify
        conn = psycopg2.connect(provision_result["connection_uri"])
        with conn.cursor() as cur:
            cur.execute("SELECT count(*) FROM employees;")
            count = cur.fetchone()[0]
            assert count == 2
            
            cur.execute("SELECT name FROM employees ORDER BY id;")
            names = [row[0] for row in cur.fetchall()]
            assert names == ["Alice", "Bob"]
        conn.close()
        
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_07_sql_ingestion_invalid(real_neon_dsn):
    """
    7. Upload a SQL file with a syntax error → confirm IngestionError is raised 
       with a clear error message.
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_id = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    ingester = SqlIngester()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        
        with pytest.raises(IngestionError) as exc:
            await ingester.ingest(DATA_DIR / "invalid.sql", provision_result)
            
        err_msg = str(exc.value).lower()
        # Should NOT just be a raw python traceback string, but our wrapped exception
        assert "sql ingestion failed on statement" in err_msg
        assert "syntax error" in err_msg
        
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_08_csv_ingestion_valid():
    """
    8. Upload a valid CSV → confirm it loads into DuckDB and column types are 
       reasonably inferred.
    """
    import duckdb
    
    dataset_id = str(uuid.uuid4())
    provisioner = DuckDBProvisioner()
    ingester = CsvIngester()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        await ingester.ingest(DATA_DIR / "valid.csv", provision_result)
        
        conn = duckdb.connect(provision_result["connection_uri"])
        
        # Check data
        res = conn.execute("SELECT count(*) FROM valid;").fetchone()
        assert res[0] == 3
        
        # Check schema inference via PRAGMA table_info
        # Columns: cid, name, type, notnull, dflt_value, pk
        schema = conn.execute("PRAGMA table_info('valid');").fetchall()
        types = {col[1]: col[2] for col in schema}
        
        assert types["id"] == "BIGINT"
        assert types["name"] == "VARCHAR"
        assert types["salary"] == "BIGINT"
        
        conn.close()
        
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_09_csv_ingestion_messy():
    """
    9. Upload a messy CSV → confirm it doesn't crash, handles inference gracefully.
    """
    import duckdb
    
    dataset_id = str(uuid.uuid4())
    provisioner = DuckDBProvisioner()
    ingester = CsvIngester()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        await ingester.ingest(DATA_DIR / "messy.csv", provision_result)
        
        conn = duckdb.connect(provision_result["connection_uri"])
        
        res = conn.execute("SELECT count(*) FROM messy;").fetchone()
        assert res[0] == 4
        
        # Pandas inference should see "wat" in salary and cast it to VARCHAR (or object)
        # since it mixes numbers and strings
        schema = conn.execute("PRAGMA table_info('messy');").fetchall()
        types = {col[1]: col[2] for col in schema}
        
        assert types["salary"] == "VARCHAR"
        
        conn.close()
        
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_10_empty_file_handling():
    """
    10. Upload an empty file → should fail with a clear error, not crash.
    """
    dataset_id = str(uuid.uuid4())
    provisioner = DuckDBProvisioner()
    ingester = CsvIngester()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        
        with NamedTemporaryFile(delete=False, suffix=".csv") as tf:
            tf.close()
            
            with pytest.raises(IngestionError) as exc:
                await ingester.ingest(Path(tf.name), provision_result)
                
            # Should fail gracefully with a descriptive error
            err_msg = str(exc.value).lower()
            assert "empty" in err_msg or "no columns" in err_msg or "no data" in err_msg
            os.unlink(tf.name)
            
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_12_large_csv_ingestion():
    """
    12. Upload a large-ish CSV (10k+ rows) → confirm it completes in a reasonable time.
    """
    import time
    dataset_id = str(uuid.uuid4())
    provisioner = DuckDBProvisioner()
    ingester = CsvIngester()
    
    # Generate 15k rows CSV
    with NamedTemporaryFile(mode="w", delete=False, suffix=".csv") as tf:
        tf.write("id,value\n")
        for i in range(15000):
            tf.write(f"{i},value_{i}\n")
        tf_name = tf.name
        
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        
        start_time = time.time()
        await ingester.ingest(Path(tf_name), provision_result)
        duration = time.time() - start_time
        
        # Pandas to_sql should easily do this under 5 seconds
        assert duration < 5.0
        
        import duckdb
        conn = duckdb.connect(provision_result["connection_uri"])
        # NamedTemporaryFile creates a file with a random name, so the table name is unknown.
        # We can query duckdb's internal schema to get the table name.
        res = conn.execute("SELECT table_name FROM information_schema.tables WHERE table_schema='main';").fetchone()
        table_name = res[0]
        res = conn.execute(f"SELECT count(*) FROM {table_name};").fetchone()
        assert res[0] == 15000
        conn.close()
        
    finally:
        os.unlink(tf_name)
        await provisioner.teardown(dataset_id)
