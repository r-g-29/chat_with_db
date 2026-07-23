import sqlglot
import sqlglot.expressions as exp
import json
import re
from typing import Tuple, Optional, Union, Dict, Any
from schemas import DatasetSchema

def validate_sql_query(query: str, engine: str, schema: DatasetSchema) -> Tuple[bool, str]:
    """
    Validates a SQL query against a schema using sqlglot.
    Rejects the query if:
    - It contains multiple/stacked SQL statements.
    - It references any table not present in the schema (ignoring query-defined CTEs/subquery aliases).
    - It references any column not present in the schema (ignoring query-defined aliases).
    - It references system tables/schemas (pg_catalog, information_schema, admin, etc.)
    """
    dialect = "postgres" if engine == "postgres" else "duckdb"
    
    try:
        # Check for multiple stacked statements (separated by semicolon)
        statements = sqlglot.parse(query, read=dialect)
        if len(statements) > 1:
            return False, "Multiple stacked statements are not allowed."
        if not statements or statements[0] is None:
            return False, "Invalid SQL syntax: query could not be parsed."
        
        expression = statements[0]
        
        # Check for system tables/schemas (pg_catalog, information_schema, admin, pg_*, etc.)
        system_keywords = {"pg_catalog", "information_schema", "admin"}
        for table_expr in expression.find_all(exp.Table):
            for part in table_expr.parts:
                part_name = part.name.lower()
                if part_name in system_keywords or part_name.startswith("pg_"):
                    return False, f"Access to system table or schema '{part_name}' is restricted."

        # Build schema structures for validation
        schema_tables = {}
        all_schema_columns = set()
        
        for table in schema.tables:
            t_name = table.name.lower()
            cols = {c.name.lower() for c in table.columns}
            schema_tables[t_name] = cols
            all_schema_columns.update(cols)
            
        # Extract tables referenced in query
        query_tables = set()
        for table_expr in expression.find_all(exp.Table):
            if table_expr.name:
                query_tables.add(table_expr.name.lower())
                
        # CTE names in the query are treated as valid query-defined tables
        cte_names = set()
        for cte in expression.find_all(exp.CTE):
            if cte.alias:
                cte_names.add(cte.alias.lower())
                
        # Subquery aliases can also act as valid tables in outer scopes
        subquery_aliases = set()
        for subquery in expression.find_all(exp.Subquery):
            if subquery.alias:
                subquery_aliases.add(subquery.alias.lower())
                
        # Validate tables: all referenced tables must exist in schema, or be a CTE / subquery alias
        for table_name in query_tables:
            if table_name not in schema_tables and table_name not in cte_names and table_name not in subquery_aliases:
                return False, f"Table '{table_name}' is not present in the provided schema."
                
        # Collect all table aliases defined in the query
        table_aliases = set()
        for table_expr in expression.find_all(exp.Table):
            if table_expr.alias:
                table_aliases.add(table_expr.alias.lower())
                
        valid_table_references = set(schema_tables.keys()) | table_aliases | cte_names | subquery_aliases

        # Extract all Column names referenced in the query
        query_columns = set()
        for col_expr in expression.find_all(exp.Column):
            if col_expr.name:
                c_name = col_expr.name.lower()
                if c_name == '*':
                    # It's a star reference like table.* or alias.*
                    table_ref = col_expr.text('table').lower()
                    if table_ref and table_ref not in valid_table_references:
                        return False, f"Table '{table_ref}' referenced in star '*' is not present in the provided schema."
                    continue
                query_columns.add(c_name)
                
        # Extract all query-defined aliases (e.g., SELECT total AS total_sum)
        query_aliases = set()
        for alias in expression.find_all(exp.Alias):
            if alias.alias:
                query_aliases.add(alias.alias.lower())
                
        # A column is valid if it is in the schema columns, or is a query-defined alias,
        # or is a CTE/subquery alias being referred to, or a special sqlglot identifier.
        for col_name in query_columns:
            if (col_name not in all_schema_columns 
                    and col_name not in query_aliases 
                    and col_name not in cte_names 
                    and col_name not in subquery_aliases):
                return False, f"Column '{col_name}' is not present in the provided schema."
                
        return True, ""
        
    except sqlglot.errors.ParseError as e:
        return False, f"SQL Parse Error: {str(e)}"
    except Exception as e:
        return False, f"Validation Error: {str(e)}"


def validate_mongo_query(query: Union[str, dict], schema: DatasetSchema) -> Tuple[bool, str]:
    """
    Validates a MongoDB query (either a shell-like string or a BSON dictionary).
    Rejects query if it references system collections/admin database or fields not in schema.
    """
    if isinstance(query, str):
        query_lower = query.lower()
        # Check for references to system. collections or admin database/commands
        if "system." in query_lower or "siblingdb" in query_lower or "getdb" in query_lower:
            return False, "Access to system databases or collections is restricted."
        clean_query = query.strip()
    else:
        clean_query = query

    collection_name = None
    fields_referenced = set()
    
    if isinstance(clean_query, str):
        # 1. Check for shell-style commands: db.<collection>.<method>(...)
        shell_match = re.match(r'^db\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)\((.*)\)$', clean_query, re.DOTALL)
        if shell_match:
            collection_name = shell_match.group(1).lower()
            args_str = shell_match.group(3)
            # Extract field names using regex (e.g., "field": or 'field': or field:)
            # We use a negative lookbehind for $ to avoid matching MongoDB operators like $gt
            field_matches = re.findall(r'(?:["\']([a-zA-Z0-9_.]+)["\']|(?<!\$)\b([a-zA-Z0-9_.]+)\b)\s*:', args_str)
            for m in field_matches:
                key = m[0] or m[1]
                if key and not key.startswith('$'):
                    root_key = key.split('.')[0]
                    fields_referenced.add(root_key.lower())
        else:
            # 2. Try to parse as JSON command
            try:
                query_json = json.loads(clean_query)
                if isinstance(query_json, dict):
                    clean_query = query_json
            except json.JSONDecodeError:
                # If not parseable as JSON, do a simple text-based boundary check
                pass

    if isinstance(clean_query, dict):
        query_json = clean_query
        # Common MongoDB keys
        collection_name = (
            query_json.get("collection") 
            or query_json.get("find") 
            or query_json.get("aggregate")
            or query_json.get("update")
            or query_json.get("delete")
        )
        
        # Recursively extract keys
        def extract_keys(obj):
            keys = set()
            if isinstance(obj, dict):
                for k, v in obj.items():
                    if not k.startswith("$"): # Ignore MongoDB operators ($match, $gt)
                        root_k = k.split('.')[0]
                        keys.add(root_k.lower())
                    keys.update(extract_keys(v))
            elif isinstance(obj, list):
                for item in obj:
                    keys.update(extract_keys(item))
            return keys
        
        fields_referenced = extract_keys(query_json)
        # Discard command keys
        for key in ["collection", "find", "aggregate", "update", "delete", "pipeline", "filter", "updates", "deletes"]:
            fields_referenced.discard(key)
    # Build schema mappings
    schema_collections = {}
    all_schema_fields = set()
    for table in schema.tables:
        c_name = table.name.lower()
        cols = {c.name.lower() for c in table.columns}
        schema_collections[c_name] = cols
        all_schema_fields.update(cols)
        
    # Validation checks
    if collection_name:
        collection_name = collection_name.lower()
        if collection_name.startswith("system.") or collection_name in ("system", "admin"):
            return False, f"Access to system collection '{collection_name}' is restricted."
            
        if collection_name not in schema_collections:
            return False, f"Collection '{collection_name}' is not present in the provided schema."
            
        # Check referenced fields
        allowed_fields = schema_collections[collection_name]
        for field in fields_referenced:
            if field not in allowed_fields:
                return False, f"Field '{field}' is not present in collection '{collection_name}'."
            
    return True, ""


def validate_query(query: Union[str, dict], engine: str, schema: DatasetSchema) -> Tuple[bool, str]:
    """
    Dispatcher function to validate queries based on the database engine.
    """
    classified_type = classify_query(query, engine)
    if classified_type not in ("SELECT", "INSERT", "UPDATE", "DELETE"):
        return False, "Unsupported statement or query type. Must be SELECT, INSERT, UPDATE, or DELETE."

    if engine in ("postgres", "duckdb"):
        return validate_sql_query(query, engine, schema)
    elif engine == "mongo":
        return validate_mongo_query(query, schema)
    else:
        return False, f"Unsupported database engine '{engine}'."


def classify_query(query: Union[str, dict], engine: str) -> Optional[str]:
    """
    Classifies the query type (SELECT, INSERT, UPDATE, DELETE) based on its AST or structure.
    """
    if isinstance(query, dict):
        if engine == "mongo":
            if "find" in query or "aggregate" in query:
                return "SELECT"
            if "insert" in query:
                return "INSERT"
            if "update" in query:
                return "UPDATE"
            if "delete" in query:
                return "DELETE"
        return "SELECT" # default fallback

    if engine in ("postgres", "duckdb"):
        try:
            dialect = "postgres" if engine == "postgres" else "duckdb"
            statements = sqlglot.parse(query, read=dialect)
            if statements and statements[0] is not None:
                expression = statements[0]
                if isinstance(expression, exp.Select):
                    return "SELECT"
                elif isinstance(expression, exp.Insert):
                    return "INSERT"
                elif isinstance(expression, exp.Update):
                    return "UPDATE"
                elif isinstance(expression, exp.Delete):
                    return "DELETE"
                
                # Check class names
                expr_name = type(expression).__name__.upper()
                if "SELECT" in expr_name:
                    return "SELECT"
                elif "INSERT" in expr_name:
                    return "INSERT"
                elif "UPDATE" in expr_name:
                    return "UPDATE"
                elif "DELETE" in expr_name:
                    return "DELETE"
        except Exception:
            pass

    # Fallback to string matching / regex for MongoDB and unparseable SQL
    query_clean = query.strip().lower()
    
    if engine == "mongo":
        if any(x in query_clean for x in [".find(", '"find"', "'find'", ".aggregate(", '"aggregate"', "'aggregate'"]):
            return "SELECT"
        if any(x in query_clean for x in [".insertone(", ".insertmany(", ".insert(", '"insert"', "'insert'"]):
            return "INSERT"
        if any(x in query_clean for x in [".updateone(", ".updatemany(", ".update(", '"update"', "'update'"]):
            return "UPDATE"
        if any(x in query_clean for x in [".deleteone(", ".deletemany(", ".remove(", '"delete"', "'delete'", '"remove"', "'remove'"]):
            return "DELETE"

    # Default regex prefix checking
    query_no_comments = re.sub(r'--.*$', '', query_clean, flags=re.MULTILINE)
    query_no_comments = re.sub(r'/\*.*?\*/', '', query_no_comments, flags=re.DOTALL)
    words = query_no_comments.strip().split()
    if words:
        first_word = words[0].upper()
        if first_word in ("SELECT", "WITH"):
            return "SELECT"
        elif first_word == "INSERT":
            return "INSERT"
        elif first_word == "UPDATE":
            return "UPDATE"
        elif first_word == "DELETE":
            return "DELETE"

    return None
