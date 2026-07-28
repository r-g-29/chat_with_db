import os
import json
import urllib.request
import urllib.error
import socket

class SchemaFetchError(Exception):
    pass

class QueryExecutionError(Exception):
    pass

def _get_base_url():
    url = os.environ.get("DATA_SERVICE_BASE_URL", "http://localhost:8001")
    return url.rstrip('/')

def _get_internal_key():
    """Return the shared internal API key for service-to-service auth."""
    return os.environ.get("INTERNAL_EXECUTE_KEY", "")

def _build_headers(auth_token: str, content_type: str = None) -> dict:
    """Build request headers with auth and optional internal key."""
    headers = {
        "Authorization": f"Bearer {auth_token}",
        "Accept": "application/json",
    }
    if content_type:
        headers["Content-Type"] = content_type

    # Fix #7: Include internal API key for service-to-service auth
    internal_key = _get_internal_key()
    if internal_key:
        headers["X-Internal-Key"] = internal_key

    return headers

def get_schema_metadata(dataset_id: str, auth_token: str) -> dict:
    url = f"{_get_base_url()}/datasets/{dataset_id}/schema"
    req = urllib.request.Request(url, headers=_build_headers(auth_token))
    
    try:
        with urllib.request.urlopen(req, timeout=15.0) as response:
            return json.loads(response.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        error_msg = e.read().decode('utf-8')
        raise SchemaFetchError(f"Failed to fetch schema ({e.code}): {error_msg}")
    except urllib.error.URLError as e:
        if isinstance(e.reason, socket.timeout) or "timed out" in str(e.reason).lower():
            raise SchemaFetchError("Request to data service timed out")
        raise SchemaFetchError(f"Network error: {e.reason}")
    except Exception as e:
        raise SchemaFetchError(f"Unexpected error: {str(e)}")

def execute_query(dataset_id: str, query: str, engine: str, auth_token: str) -> dict:
    url = f"{_get_base_url()}/datasets/{dataset_id}/execute"
    data = json.dumps({
        "query": query,
        "engine": engine
    }).encode('utf-8')
    
    req = urllib.request.Request(
        url, data=data,
        headers=_build_headers(auth_token, content_type="application/json"),
        method="POST"
    )
    
    try:
        with urllib.request.urlopen(req, timeout=15.0) as response:
            return json.loads(response.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        error_msg = e.read().decode('utf-8')
        raise QueryExecutionError(f"Failed to execute query ({e.code}): {error_msg}")
    except urllib.error.URLError as e:
        if isinstance(e.reason, socket.timeout) or "timed out" in str(e.reason).lower():
            raise QueryExecutionError("Request to data service timed out")
        raise QueryExecutionError(f"Network error: {e.reason}")
    except Exception as e:
        raise QueryExecutionError(f"Unexpected error: {str(e)}")
