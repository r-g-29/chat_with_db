"""
app/services/dataset_service.py
────────────────────────────────
Orchestrates the full provision → ingest → introspect → save pipeline
for a single dataset.

This function is called as a FastAPI BackgroundTask after the 201 is
returned to the client. It updates the dataset status in Supabase at
each step so the polling endpoint always reflects the real state.

Pipeline:
  1. Pick the right Provisioner (Neon / Mongo / DuckDB)
  2. provision() → write scoped credentials to Supabase
  3. Pick the right Ingester (SQL / CSV / Mongo)
  4. ingest()
  5. Pick the right Introspector (Postgres / Mongo / DuckDB)
  6. introspect() → SchemaMetaResponse
  7. save_schema() to Supabase
  8. mark_dataset_ready()
  On any exception → mark_dataset_failed(error)
"""

from __future__ import annotations

import logging
import tempfile
from pathlib import Path
from typing import Literal

from supabase import AsyncClient

from app.ingestion.csv import CsvIngester
from app.ingestion.mongo import MongoIngester
from app.ingestion.sql import SqlIngester
from app.introspection.duckdb import DuckDBIntrospector
from app.introspection.mongo import MongoIntrospector
from app.introspection.postgres import PostgresIntrospector
from app.provisioning.duckdb import DuckDBProvisioner
from app.provisioning.mongo import MongoAtlasProvisioner
from app.provisioning.neon import NeonProvisioner
from app.services.credentials import TenantCredentials, store_tenant_credentials
from app.services.supabase_writer import SupabaseWriter

logger = logging.getLogger(__name__)

DbType = Literal["sql", "nosql", "csv"]


async def run_pipeline(
    *,
    dataset_id: str,
    user_id: str,
    db_type: DbType,
    file_path: Path,
    supabase: AsyncClient,
) -> None:
    """
    Full provision → ingest → introspect → persist pipeline.

    Intended to run inside a FastAPI BackgroundTask. All errors are
    caught and written to the `datasets.error_message` column.

    Args:
        dataset_id: UUID assigned at route level before this is called.
        user_id:    Supabase user UUID.
        db_type:    'sql' | 'nosql' | 'csv'
        file_path:  Path to the uploaded file (in a temp directory).
        supabase:   Async Supabase client (service role).
    """
    writer = SupabaseWriter(supabase)

    try:
        # ── Step 1: Provision ─────────────────────────────────────────────────
        provisioner = _pick_provisioner(db_type)
        logger.info("[%s] Provisioning (%s)…", dataset_id, db_type)
        provision_result = await provisioner.provision(dataset_id, user_id)

        # Build TenantCredentials for storage
        import urllib.parse as up
        parsed_uri = up.urlparse(provision_result["connection_uri"])
        
        # Deduce host/port for storage depending on scheme
        host = parsed_uri.hostname or ""
        port = parsed_uri.port or 0
        
        creds: TenantCredentials = {
            "engine": _pick_engine(db_type),
            "host": host,
            "port": port,
            "db_name": provision_result["db_name"],
            "username": provision_result["username"],
            "password": provision_result["password"],
            "dsn": provision_result["connection_uri"],
        }
        
        await store_tenant_credentials(dataset_id, creds, supabase)

        # ── Step 2: Ingest ────────────────────────────────────────────────────
        ingester = _pick_ingester(db_type, file_path)
        logger.info("[%s] Ingesting file '%s'…", dataset_id, file_path.name)
        await ingester.ingest(file_path, provision_result)

        # ── Step 3: Introspect ────────────────────────────────────────────────
        introspector = _pick_introspector(db_type)
        logger.info("[%s] Introspecting schema…", dataset_id)
        schema = await introspector.introspect(dataset_id, provision_result)

        # ── Step 4: Persist schema ────────────────────────────────────────────
        await writer.save_schema(dataset_id, schema.to_jsonb())

        # ── Step 5: Mark ready ────────────────────────────────────────────────
        await writer.mark_dataset_ready(dataset_id)
        logger.info("[%s] Pipeline complete ✓", dataset_id)

    except Exception as exc:
        logger.exception("[%s] Pipeline failed: %s", dataset_id, exc)
        
        # ── Cleanup: Teardown infrastructure ──────────────────────────────────
        try:
            provisioner = _pick_provisioner(db_type)
            await provisioner.teardown(dataset_id)
        except Exception as cleanup_exc:
            logger.error("[%s] Cleanup failed during pipeline error: %s", dataset_id, cleanup_exc)
            
        # ── Cleanup: Delete record completely from database ───────────────────
        await writer.delete_dataset(dataset_id, user_id)
    finally:
        # Clean up the temp file regardless of outcome
        if file_path.exists():
            file_path.unlink(missing_ok=True)


# ── Factory helpers ───────────────────────────────────────────────────────────

def _pick_provisioner(db_type: DbType):
    if db_type == "sql":
        return NeonProvisioner()
    if db_type == "nosql":
        return MongoAtlasProvisioner()
    if db_type == "csv":
        return DuckDBProvisioner()
    raise ValueError(f"Unknown db_type: {db_type!r}")


def _pick_ingester(db_type: DbType, file_path: Path):
    """
    Choose ingester based on db_type and file extension.
    sql   → SqlIngester (for .sql dumps)
    nosql → MongoIngester (for .json / NDJSON exports)
    csv   → CsvIngester (for .csv / .xlsx)
    """
    if db_type == "sql":
        return SqlIngester()
    if db_type == "nosql":
        return MongoIngester()
    if db_type == "csv":
        return CsvIngester()
    raise ValueError(f"Unknown db_type: {db_type!r}")


def _pick_introspector(db_type: DbType):
    if db_type == "sql":
        return PostgresIntrospector()
    if db_type == "nosql":
        return MongoIntrospector()
    if db_type == "csv":
        return DuckDBIntrospector()
    raise ValueError(f"Unknown db_type: {db_type!r}")

def _pick_engine(db_type: DbType) -> str:
    if db_type == "sql":
        return "postgres"
    if db_type == "nosql":
        return "mongo"
    if db_type == "csv":
        return "duckdb"
    raise ValueError(f"Unknown db_type: {db_type!r}")
