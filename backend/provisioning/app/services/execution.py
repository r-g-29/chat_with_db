"""
app/services/execution.py
─────────────────────────
Internal service for executing queries against tenant databases.

It handles fetching and decrypting tenant credentials, instantiating the
correct DB driver based on the engine, running the query with safety
guards (timeout + row limits), and returning normalised list-of-dicts results.
"""

from __future__ import annotations

import logging
from typing import Any

from supabase import AsyncClient

from app.config import get_settings
from app.services.credentials import get_tenant_credentials
from app.services.supabase_writer import SupabaseWriter

logger = logging.getLogger(__name__)


async def execute_query(
    dataset_id: str,
    query: str | dict,
    supabase: AsyncClient,
) -> list[dict[str, Any]]:
    """
    Execute a query against a tenant's isolated database.

    Args:
        dataset_id: The UUID of the dataset.
        query:      The query string (SQL for Postgres/DuckDB) or
                    a query dict for MongoDB (e.g. {"find": "users", "filter": {}}).
        supabase:   Async Supabase service-role client.

    Returns:
        A list of dicts representing the rows/documents returned.

    Raises:
        ValueError: if the engine is unsupported or query is invalid.
        RuntimeError: if the query execution fails or times out.
    """
    settings = get_settings()

    # Get engine type first to avoid decrypting credentials if we don't need to
    writer = SupabaseWriter(supabase)
    engine = await writer.get_engine_for_dataset(dataset_id)
    
    if not engine:
        raise ValueError(f"Dataset {dataset_id} not found.")

    # Fetch and decrypt credentials
    creds = await get_tenant_credentials(dataset_id, supabase)

    if engine == "postgres":
        if not isinstance(query, str):
            raise ValueError("Postgres queries must be strings.")
        return _execute_postgres(creds["dsn"], query, settings.query_timeout_seconds, settings.query_row_limit)
    elif engine == "duckdb":
        if not isinstance(query, str):
            raise ValueError("DuckDB queries must be strings.")
        return _execute_duckdb(creds["dsn"], query, settings.query_row_limit)
    elif engine == "mongo":
        if not isinstance(query, dict):
            raise ValueError("MongoDB queries must be dictionaries.")
        return _execute_mongo(creds["dsn"], creds["db_name"], query, settings.query_timeout_seconds, settings.query_row_limit)
    else:
        raise ValueError(f"Unsupported engine: {engine}")


def _validate_sql_security(query: str) -> None:
    """Basic blocklist to prevent highly destructive or invasive queries."""
    blocked_keywords = [
        "pg_sleep", "pg_read_file", "pg_write_file", "lo_import", "lo_export", 
        "dblink", "execute", "create function", "alter role", "grant", "drop database", 
        "create extension", "copy "
    ]
    query_upper = query.upper()
    for kw in blocked_keywords:
        if kw.upper() in query_upper:
            raise ValueError(f"Query contains forbidden keyword/function: {kw}")


def _execute_postgres(dsn: str, query: str, timeout: int, row_limit: int) -> list[dict[str, Any]]:
    """Execute SQL on Postgres with statement_timeout and a row limit wrapper."""
    import psycopg2
    import psycopg2.extras
    
    # Wrap query in a subquery to enforce row limit safely for SELECTs
    query_stripped = query.strip()
    _validate_sql_security(query_stripped)
    
    if query_stripped.upper().startswith("SELECT"):
        limited_query = f"SELECT * FROM ({query_stripped}) AS __q LIMIT {row_limit}"
    else:
        limited_query = query_stripped

    conn: psycopg2.extensions.connection | None = None
    try:
        # Use a short connection timeout as well
        conn = psycopg2.connect(dsn, connect_timeout=5)
        conn.autocommit = False

        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            # Enforce server-side execution timeout
            cur.execute(f"SET statement_timeout = {timeout * 1000};")
            cur.execute(limited_query)
            
            # If the query is an INSERT/UPDATE/DELETE with no RETURNING clause,
            # cur.description is None. Return empty list.
            if cur.description is None:
                conn.commit()
                return []
                
            rows = cur.fetchall()
            conn.commit()
            return [dict(row) for row in rows]
            
    except psycopg2.Error as exc:
        if conn and not conn.closed:
            conn.rollback()
        raise RuntimeError(f"Postgres execution failed: {exc}") from exc
    finally:
        if conn and not conn.closed:
            conn.close()


def _execute_duckdb(db_path: str, query: str, row_limit: int) -> list[dict[str, Any]]:
    """Execute SQL on DuckDB with a row limit wrapper."""
    import duckdb
    
    query_stripped = query.strip()
    _validate_sql_security(query_stripped)

    if query_stripped.upper().startswith("SELECT"):
        limited_query = f"SELECT * FROM ({query_stripped}) LIMIT {row_limit}"
    else:
        limited_query = query_stripped
    
    try:
        # read_only=False because the user might want to CREATE VIEW or UPDATE
        conn = duckdb.connect(db_path, read_only=False)
        try:
            # fetchdf() returns a pandas DataFrame, to_dict("records") returns list[dict]
            df = conn.execute(limited_query).fetchdf()
            return df.to_dict(orient="records")
        finally:
            conn.close()
    except duckdb.Error as exc:
        raise RuntimeError(f"DuckDB execution failed: {exc}") from exc


def _execute_mongo(dsn: str, db_name: str, query: dict, timeout: int, row_limit: int) -> list[dict[str, Any]]:
    """
    Execute a raw MongoDB command.
    Accepts raw commands like: {"find": "users", "filter": {"age": {"$gt": 20}}, "limit": 10}
    """
    from pymongo import MongoClient
    from pymongo.errors import PyMongoError
    
    # Enforce limit globally in the command document
    # If it's a find/aggregate, overwrite or set the limit
    if "find" in query or "aggregate" in query:
        query["limit"] = min(query.get("limit", row_limit), row_limit)
    
    client: MongoClient | None = None
    try:
        # Enforce server selection and socket timeouts
        timeout_ms = timeout * 1000
        client = MongoClient(
            dsn, 
            serverSelectionTimeoutMS=5000, 
            socketTimeoutMS=timeout_ms
        )
        db = client[db_name]
        
        # command() executes raw BSON commands
        result = db.command(query)
        
        # Normalize find/aggregate cursor results to a flat list
        if "cursor" in result and "firstBatch" in result["cursor"]:
            return result["cursor"]["firstBatch"]
        
        # Normalise single doc returns (e.g. from insert)
        return [result]
        
    except PyMongoError as exc:
        raise RuntimeError(f"MongoDB execution failed: {exc}") from exc
    finally:
        if client:
            client.close()
