import random
import uuid
import logging
import time
from typing import List, Dict, Any, Optional
from schemas import DatasetSchema, TableSchema, ColumnSchema, ForeignKeySchema

logger = logging.getLogger("api.services.executor")

# In-memory storage for pending queries requiring user confirmation
# token -> { "query": str, "query_type": str, "engine": str, "dataset_id": str, "schema": DatasetSchema, "expires_at": float }
_pending_queries: Dict[str, Dict[str, Any]] = {}


def store_pending_query(query: str, query_type: str, engine: str, dataset_id: str, schema: DatasetSchema) -> str:
    """
    Stores a query that requires user confirmation and returns a confirmation token.
    Cleans up expired tokens from the cache.
    """
    now = time.time()
    # Evict expired tokens to prevent memory growth
    expired_tokens = [t for t, data in _pending_queries.items() if now > data.get("expires_at", 0)]
    for t in expired_tokens:
        _pending_queries.pop(t, None)
        
    token = f"confirm_{uuid.uuid4().hex[:16]}"
    # Expires in 5 minutes
    _pending_queries[token] = {
        "query": query,
        "query_type": query_type,
        "engine": engine,
        "dataset_id": dataset_id,
        "schema": schema,
        "expires_at": now + 300.0
    }
    logger.info(f"Stored pending destructive query under token: {token} (expires in 5m)")
    return token


def pop_pending_query(token: str) -> Optional[Dict[str, Any]]:
    """
    Retrieves and removes a pending query from cache by its confirmation token.
    Rejects the token if it has expired.
    """
    pending = _pending_queries.pop(token, None)
    if pending:
        if time.time() > pending.get("expires_at", 0):
            logger.warning(f"Confirmation token {token} has expired.")
            return None
        return pending
    return None


def execute_select_query(query: str, engine: str, schema: DatasetSchema) -> List[Dict[str, Any]]:
    """
    Mock query execution for SELECT queries.
    Inspects which tables/columns are referenced and returns dummy data that matches the schema structure.
    """
    query_lower = query.lower()
    
    # 1. Identify which tables are referenced in the query
    referenced_tables = []
    for table in schema.tables:
        if table.name.lower() in query_lower:
            referenced_tables.append(table)
            
    # Fallback to the first table if none detected
    if not referenced_tables and schema.tables:
        referenced_tables = [schema.tables[0]]
        
    if not referenced_tables:
        return []
        
    # 2. Determine number of mock rows to generate
    row_count = random.randint(1, 3)
    results = []
    
    # Helper to generate structured dummy values
    def get_dummy_val(col_name: str, col_type: str, row_idx: int) -> Any:
        col_name_lower = col_name.lower()
        col_type_lower = col_type.lower()
        
        # Specific name-based heuristics
        if "email" in col_name_lower:
            return f"customer{row_idx}@example.com"
        elif "name" in col_name_lower:
            names = ["Alice Vance", "Bob Miller", "Charlie Cooper"]
            return names[row_idx % len(names)]
        elif "id" in col_name_lower:
            return row_idx
        elif "total" in col_name_lower or "amount" in col_name_lower or "price" in col_name_lower:
            return round(15.50 * row_idx + random.uniform(5.0, 20.0), 2)
        elif "status" in col_name_lower:
            return "completed" if row_idx % 2 == 0 else "pending"
            
        # General type-based heuristics
        if "int" in col_type_lower or "serial" in col_type_lower:
            return random.randint(10, 500)
        elif "num" in col_type_lower or "float" in col_type_lower or "double" in col_type_lower or "decimal" in col_type_lower:
            return round(random.uniform(10.0, 100.0), 2)
        elif "bool" in col_type_lower:
            return True
        else:
            return f"mock_val_{row_idx}"

    # 3. Build mock rows
    for r in range(1, row_count + 1):
        row = {}
        for table in referenced_tables:
            for col in table.columns:
                row[col.name] = get_dummy_val(col.name, col.type, r)
        results.append(row)
        
    return results


# TODO: INTEGRATION POINT — replace with real call to Data/Infra service, see api-contract.md
def get_schema_metadata(dataset_id: str) -> DatasetSchema:
    """
    Fetches the schema metadata for the given dataset_id.
    Currently returns the hardcoded sample schema.
    """
    engine = "postgres"
    dataset_lower = dataset_id.lower()
    
    if "mongo" in dataset_lower:
        engine = "mongo"
    elif "duck" in dataset_lower:
        engine = "duckdb"
        
    return DatasetSchema(
        dataset_id=dataset_id,
        engine=engine,
        tables=[
            TableSchema(
                name="customers",
                columns=[
                    ColumnSchema(name="id", type="integer", primary_key=True),
                    ColumnSchema(name="email", type="text"),
                    ColumnSchema(name="name", type="text"),
                    ColumnSchema(name="signup_date", type="text")
                ]
            ),
            TableSchema(
                name="orders",
                columns=[
                    ColumnSchema(name="id", type="integer", primary_key=True),
                    ColumnSchema(name="customer_id", type="integer"),
                    ColumnSchema(name="total", type="numeric"),
                    ColumnSchema(name="status", type="text"),
                    ColumnSchema(name="order_date", type="text")
                ],
                foreign_keys=[
                    ForeignKeySchema(
                        column="customer_id",
                        references_table="customers",
                        references_column="id"
                    )
                ]
            )
        ]
    )


# TODO: INTEGRATION POINT — replace with real call to Data/Infra service, see api-contract.md
def execute_query(dataset_id: str, query: str, engine: str) -> Dict[str, Any]:
    """
    Executes a query (SELECT, INSERT, UPDATE, DELETE) against the dataset.
    Returns a dictionary with 'results' (list of rows or None) and 'row_count' (int).
    """
    from services.validator import classify_query
    query_type = classify_query(query, engine)
    
    if query_type == "SELECT":
        schema = get_schema_metadata(dataset_id)
        results = execute_select_query(query, engine, schema)
        return {
            "results": results,
            "row_count": len(results)
        }
    else:
        affected_rows = random.randint(1, 100)
        return {
            "results": None,
            "row_count": affected_rows
        }
