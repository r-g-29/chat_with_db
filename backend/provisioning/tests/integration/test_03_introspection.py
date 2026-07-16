"""
tests/integration/test_03_introspection.py
──────────────────────────────────────────
Task 3: Schema Introspection tests.
"""

import uuid
from pathlib import Path

import pytest

from app.ingestion.sql import SqlIngester
from app.ingestion.csv import CsvIngester
from app.introspection.postgres import PostgresIntrospector
from app.introspection.duckdb import DuckDBIntrospector
from app.provisioning.neon import NeonProvisioner
from app.provisioning.duckdb import DuckDBProvisioner

DATA_DIR = Path(__file__).parent / "data"


@pytest.mark.asyncio
async def test_13_sql_introspection_fks(real_neon_dsn):
    """
    13. After ingesting a SQL schema with foreign keys, confirm GET 
        /datasets/{id}/schema correctly returns the foreign_keys array matching 
        the contract shape.
    15. Test a schema with a self-referencing foreign key (manager_id) → 
        confirm this doesn't break introspection.
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_id = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    ingester = SqlIngester()
    introspector = PostgresIntrospector()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        await ingester.ingest(DATA_DIR / "fk.sql", provision_result)
        
        schema = await introspector.introspect(dataset_id, provision_result)
        schema_dict = schema.model_dump()
        
        assert schema_dict["engine"] == "postgres"
        
        # Find tables
        tables = {t["name"]: t for t in schema_dict["tables"]}
        assert "departments" in tables
        assert "employees" in tables
        
        # Check FKs in employees table
        emp_fks = tables["employees"]["foreign_keys"]
        assert len(emp_fks) == 2
        
        dept_fk = next(fk for fk in emp_fks if fk["column"] == "department_id")
        assert dept_fk["references_table"] == "departments"
        assert dept_fk["references_column"] == "id"
        
        # Test 15: Self-referencing FK
        mgr_fk = next(fk for fk in emp_fks if fk["column"] == "manager_id")
        assert mgr_fk["references_table"] == "employees"
        assert mgr_fk["references_column"] == "id"
        
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_14_sql_introspection_no_fks(real_neon_dsn):
    """
    14. Test a schema with no foreign keys at all → confirm it still returns 
        valid JSON (empty foreign_keys array, not null or missing field).
    """
    if not real_neon_dsn:
        pytest.skip("NEON_ADMIN_DSN not set")

    dataset_id = str(uuid.uuid4())
    provisioner = NeonProvisioner()
    ingester = SqlIngester()
    introspector = PostgresIntrospector()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        await ingester.ingest(DATA_DIR / "valid.sql", provision_result)
        
        schema = await introspector.introspect(dataset_id, provision_result)
        schema_dict = schema.model_dump()
        
        tables = {t["name"]: t for t in schema_dict["tables"]}
        
        emp_fks = tables["employees"]["foreign_keys"]
        assert isinstance(emp_fks, list)
        assert len(emp_fks) == 0
        
    finally:
        await provisioner.teardown(dataset_id)


@pytest.mark.asyncio
async def test_16_duckdb_introspection_shape():
    """
    16. Test schema introspection on the CSV/DuckDB path and confirm the output 
        shape matches the same contract as the SQL path (engine: "duckdb").
    """
    dataset_id = str(uuid.uuid4())
    provisioner = DuckDBProvisioner()
    ingester = CsvIngester()
    introspector = DuckDBIntrospector()
    
    try:
        provision_result = await provisioner.provision(dataset_id, "user-123")
        await ingester.ingest(DATA_DIR / "valid.csv", provision_result)
        
        schema = await introspector.introspect(dataset_id, provision_result)
        schema_dict = schema.model_dump()
        
        assert schema_dict["engine"] == "duckdb"
        assert len(schema_dict["tables"]) == 1
        
        table = schema_dict["tables"][0]
        assert table["name"] == "valid"
        assert len(table["columns"]) > 0
        assert isinstance(table["foreign_keys"], list)
        assert len(table["foreign_keys"]) == 0
        
    finally:
        await provisioner.teardown(dataset_id)
