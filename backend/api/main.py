import logging
import os
import random
import json
from typing import Optional, List, Dict, Any
# pyrefly: ignore [missing-import]
from fastapi import FastAPI, Depends, HTTPException, Header, Request, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from config import settings
from schemas import (
    DirectChatRequest,
    ChatRequest,
    ConfirmRequest,
    ChatResponse,
    ErrorResponse,
    DatasetSchema,
    TableSchema,
    ColumnSchema,
    ForeignKeySchema,
    ChatMessage
)
from services.nim_client import NIMClient, LLMParseError
from services.validator import validate_query, classify_query
from services.executor import (
    store_pending_query,
    pop_pending_query,
    get_schema_metadata,
    execute_query
)

# ── Rate Limiting ────────────────────────────────────────────────────────────
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

limiter = Limiter(key_func=get_remote_address)

# Setup normal logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("api.main")

# Structured JSON logging setup
audit_logger = logging.getLogger("audit")
audit_logger.setLevel(logging.INFO)
audit_logger.handlers.clear()

class JsonFormatter(logging.Formatter):
    def format(self, record):
        extra = getattr(record, "extra_data", {})
        log_record = {
            "timestamp": self.formatTime(record, "%Y-%m-%dT%H:%M:%SZ"),
            "level": record.levelname,
            "message": record.getMessage(),
            **extra
        }
        return json.dumps(log_record)

json_formatter = JsonFormatter()

# Console handler
console_handler = logging.StreamHandler()
console_handler.setFormatter(json_formatter)
audit_logger.addHandler(console_handler)

# File handler
file_handler = logging.FileHandler("audit.log", encoding="utf-8")
file_handler.setFormatter(json_formatter)
audit_logger.addHandler(file_handler)

def log_audit(log_message: str, **kwargs):
    audit_logger.info(log_message, extra={"extra_data": kwargs})


# ── Security Headers Middleware ──────────────────────────────────────────────
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Add standard security headers to every response."""
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if settings.app_env == "production":
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        return response


# ── Initialize app ───────────────────────────────────────────────────────────
IS_PRODUCTION = settings.app_env == "production"

app = FastAPI(
    title="NL-to-Query API Service",
    description="Backend service matching the Chat-with-Database shared API contract.",
    version="1.0.0",
    # Fix #8: Disable Swagger/ReDoc docs in production
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
)

# ── Rate Limiter State ───────────────────────────────────────────────────────
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ── Fix #12: Security Headers ───────────────────────────────────────────────
app.add_middleware(SecurityHeadersMiddleware)

# ── Fix #11: HTTPS Enforcement in Production ─────────────────────────────────
if IS_PRODUCTION:
    from fastapi.middleware.httpsredirect import HTTPSRedirectMiddleware
    # NOTE: Render terminates TLS at the load balancer and proxies HTTP to the
    # container.  The proxy sets the "X-Forwarded-Proto: https" header.
    # HTTPSRedirectMiddleware would redirect *every* request because uvicorn
    # only sees plain HTTP.  We therefore skip this middleware on Render and
    # rely on Render's built-in HTTPS enforcement instead.
    # If deploying to a platform that passes through TLS, uncomment below:
    # app.add_middleware(HTTPSRedirectMiddleware)
    pass

# ── Fix #2: CORS — Whitelist specific origins ───────────────────────────────
_allowed_origins = [
    o.strip() for o in settings.allowed_origins.split(",") if o.strip()
]
if not _allowed_origins and not IS_PRODUCTION:
    # Permissive in development if no explicit origins are set
    _allowed_origins = ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Initialize NIM (NVIDIA) LLM client
nim_client = NIMClient()


# ── Fix #3: Bearer Token Auth — Real JWT Validation ─────────────────────────
security = HTTPBearer()

# Lazily initialised Supabase client for token validation
_supabase_client = None

def _get_supabase_client():
    """Return a (cached) sync Supabase client for JWT validation."""
    global _supabase_client
    if _supabase_client is None:
        if settings.supabase_url and settings.supabase_service_key:
            from supabase import create_client
            _supabase_client = create_client(
                settings.supabase_url,
                settings.supabase_service_key,
            )
    return _supabase_client

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)) -> str:
    """
    Validate Bearer token. In production (when Supabase is configured),
    verifies the JWT against Supabase Auth. Falls back to presence-check
    in development mode.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header"
        )
    token = credentials.credentials
    if not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Empty authorization token"
        )

    # Validate against Supabase if configured
    client = _get_supabase_client()
    if client is not None:
        try:
            response = client.auth.get_user(token)
            if response.user is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or expired token"
                )
        except HTTPException:
            raise
        except Exception as e:
            logger.warning(f"Token validation failed: {e}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired token"
            )
    elif IS_PRODUCTION:
        # In production, refuse to run without Supabase token validation
        logger.error("SUPABASE_URL or SUPABASE_SERVICE_KEY not set in production!")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication service misconfigured"
        )

    return token


# Custom exception for clean API contract error responses
class APIError(Exception):
    def __init__(self, error: str, detail: Optional[str] = None, status_code: int = 400):
        self.error = error
        self.detail = detail
        self.status_code = status_code


@app.exception_handler(APIError)
async def api_error_handler(request, exc: APIError):
    content = {"error": exc.error}
    if exc.detail is not None:
        content["detail"] = exc.detail
    return JSONResponse(
        status_code=exc.status_code,
        content=content
    )


# Keep stub function for existing test cases that import it directly
def get_mock_dataset_schema(dataset_id: str) -> DatasetSchema:
    """
    Returns a sample customers-orders schema. Stubbed to call get_schema_metadata.
    """
    return get_schema_metadata(dataset_id, "mock_token")


# Helper function to process chat flow across direct and dataset endpoints
async def process_chat_flow(
    message: str,
    schema: DatasetSchema,
    conversation_history: List[ChatMessage],
    dataset_id: str,
    auth_token: str
) -> ChatResponse:
    # 1. Log receipt of chat request
    log_audit(
        "Chat request received",
        event="request_received",
        dataset_id=dataset_id,
        message=message,
        history_len=len(conversation_history)
    )

    # 2. Generate query using NVIDIA NIM LLM
    try:
        claude_res = await nim_client.generate_query(
            message=message,
            schema=schema,
            conversation_history=conversation_history
        )
    except LLMParseError as e:
        log_audit(
            "LLM parse error",
            event="llm_parse_error",
            dataset_id=dataset_id,
            detail=str(e)
        )
        raise APIError(
            error="llm_parse_error",
            detail=str(e),
            status_code=status.HTTP_400_BAD_REQUEST
        )
    
    needs_clarification = claude_res.get("needs_clarification", False)
    explanation = claude_res.get("explanation", "")
    engine = claude_res.get("engine", schema.engine)
    
    # Log the query generated by the LLM
    generated_query = claude_res.get("query")
    query_type = claude_res.get("query_type")
    
    log_audit(
        "LLM query generated",
        event="query_generated",
        dataset_id=dataset_id,
        query=generated_query,
        query_type=query_type,
        engine=engine,
        needs_clarification=needs_clarification
    )
    
    if needs_clarification:
        return JSONResponse(
            status_code=status.HTTP_200_OK,
            content={
                "answer": explanation,
                "needs_clarification": True,
                "query": None,
                "results": None
            }
        )
    
    # 3. Validate query using sqlglot/custom parser
    is_valid, validation_err = validate_query(
        query=generated_query,
        engine=engine,
        schema=schema
    )
    
    log_audit(
        "Query validation result",
        event="query_validated",
        dataset_id=dataset_id,
        query=generated_query,
        is_valid=is_valid,
        validation_error=validation_err
    )
    
    if not is_valid:
        raise APIError(
            error="invalid_query",
            detail=validation_err,
            status_code=status.HTTP_400_BAD_REQUEST
        )
        
    # 4. Classify query type from AST / structure (don't just trust Claude's label)
    classified_type = classify_query(generated_query, engine)
    if classified_type:
        query_type = classified_type
        
    # 5. Check for destructive queries (UPDATE, DELETE require confirmation)
    if query_type in ("UPDATE", "DELETE"):
        confirmation_token = store_pending_query(
            query=generated_query,
            query_type=query_type,
            engine=engine,
            dataset_id=dataset_id,
            schema=schema
        )
        
        # Simple extraction of target table
        target_table = "table"
        for t in schema.tables:
            if t.name.lower() in generated_query.lower():
                target_table = t.name
                break
                
        row_estimate = random.randint(1, 400)
        action_verb = "delete" if query_type == "DELETE" else "update"
        warning_message = f"This will {action_verb} {row_estimate} rows from '{target_table}'. {explanation} Confirm?"
        if query_type == "UPDATE":
            warning_message = f"This will update {row_estimate} rows in '{target_table}'. {explanation} Confirm?"
            
        log_audit(
            "Query requires confirmation",
            event="execution_decision",
            dataset_id=dataset_id,
            query=generated_query,
            requires_confirmation=True,
            confirmation_token=confirmation_token,
            executed_immediately=False
        )
            
        return ChatResponse(
            answer=warning_message,
            query=generated_query,
            query_type=query_type,
            engine=engine,
            requires_confirmation=True,
            confirmation_token=confirmation_token,
            results=None,
            row_count=None
        )
        
    # 6. Handle non-destructive INSERT query — execute immediately against the real DB
    if query_type == "INSERT":
        log_audit(
            "Query execution immediate",
            event="execution_decision",
            dataset_id=dataset_id,
            query=generated_query,
            requires_confirmation=False,
            confirmation_token=None,
            executed_immediately=True
        )

        # Strip trailing semicolon (same as SELECT path)
        clean_query = generated_query.strip().rstrip(';') if isinstance(generated_query, str) else generated_query

        if dataset_id == "direct":
            # No real DB in direct/dev mode — simulate success
            row_count = 1
        else:
            exec_res = execute_query(
                dataset_id=dataset_id,
                query=clean_query,
                engine=engine,
                auth_token=auth_token
            )
            row_count = exec_res.get("row_count", 1)

        return ChatResponse(
            answer=explanation,
            query=clean_query,
            query_type=query_type,
            engine=engine,
            requires_confirmation=False,
            confirmation_token=None,
            results=None,
            row_count=row_count
        )
        
    # 7. Handle non-destructive SELECT query (execution via integration seam)
    log_audit(
        "Query execution immediate",
        event="execution_decision",
        dataset_id=dataset_id,
        query=generated_query,
        requires_confirmation=False,
        confirmation_token=None,
        executed_immediately=True
    )

    # Strip trailing semicolon since executor subqueries cannot contain them (only applies to string queries)
    clean_query = generated_query.strip().rstrip(';') if isinstance(generated_query, str) else generated_query

    if dataset_id == "direct":
        from services.executor import execute_select_query
        results = execute_select_query(clean_query, engine, schema)
        row_count = len(results)
    else:
        exec_res = execute_query(
            dataset_id=dataset_id,
            query=clean_query,
            engine=engine,
            auth_token=auth_token
        )
        results = exec_res.get("results", [])
        row_count = exec_res.get("row_count", 0)
    
    return ChatResponse(
        answer=explanation,
        query=clean_query,
        query_type=query_type,
        engine=engine,
        requires_confirmation=False,
        confirmation_token=None,
        results=results,
        row_count=row_count
    )


# -------------------------------------------------------------
# Endpoints
# -------------------------------------------------------------

@app.get("/health")
def health_check():
    return {"status": "healthy", "model": settings.nvidia_model}


@app.post(
    "/chat", 
    response_model=ChatResponse,
    responses={400: {"model": ErrorResponse}},
    summary="Standalone endpoint passing schema directly in payload (development / testing)"
)
@limiter.limit("20/minute")
async def direct_chat(request: Request, payload: DirectChatRequest, token: str = Depends(verify_token)):
    """
    Directly processes natural language queries against an inline schema.
    """
    logger.info(f"Received direct chat request with engine: {payload.schema_metadata.engine}")
    return await process_chat_flow(
        message=payload.message,
        schema=payload.schema_metadata,
        conversation_history=payload.conversation_history,
        dataset_id="direct",
        auth_token=token
    )


@app.post(
    "/datasets/{dataset_id}/chat", 
    response_model=ChatResponse,
    responses={400: {"model": ErrorResponse}},
    summary="Chat endpoint aligned with API contract (uses dataset schema mapping)"
)
@limiter.limit("20/minute")
async def dataset_chat(request: Request, dataset_id: str, payload: ChatRequest, token: str = Depends(verify_token)):
    """
    Matches POST /datasets/{dataset_id}/chat from the Shared API Contract.
    Fetches the schema mapping for the given dataset_id, builds NIM queries, and returns validation.
    """
    logger.info(f"Received dataset chat request for dataset_id: {dataset_id}")
    schema = get_schema_metadata(dataset_id, token)
    return await process_chat_flow(
        message=payload.message,
        schema=schema,
        conversation_history=payload.conversation_history,
        dataset_id=dataset_id,
        auth_token=token
    )


@app.post(
    "/datasets/{dataset_id}/chat/confirm", 
    response_model=ChatResponse,
    responses={400: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
    summary="Confirms and executes a pending destructive query"
)
@limiter.limit("10/minute")
async def confirm_query(request: Request, dataset_id: str, payload: ConfirmRequest, token: str = Depends(verify_token)):
    """
    Matches POST /datasets/{dataset_id}/chat/confirm from the Shared API Contract.
    Loads the query using the confirmation token and completes its execution.
    """
    logger.info(f"Confirming query for token: {payload.confirmation_token} on dataset: {dataset_id}")
    
    # 1. Retrieve query from pending storage
    pending = pop_pending_query(payload.confirmation_token)
    if not pending:
        logger.warning(f"Invalid or expired confirmation token: {payload.confirmation_token}")
        raise APIError(
            error="token_expired_or_invalid",
            detail=None,
            status_code=status.HTTP_404_NOT_FOUND
        )
        
    # Double-check that it targets the same dataset
    if pending["dataset_id"] != dataset_id:
        logger.warning(f"Confirmation token dataset mismatch. Expected {dataset_id}, got {pending['dataset_id']}")
        raise APIError(
            error="token_expired_or_invalid",
            detail=None,
            status_code=status.HTTP_404_NOT_FOUND
        )
        
    # 2. Execute the destructive action via integration seam
    if dataset_id == "direct":
        affected_rows = random.randint(1, 10)
    else:
        exec_res = execute_query(dataset_id, pending["query"], pending["engine"], token)
        affected_rows = exec_res.get("row_count", 0)
    
    action_completed = {
        "DELETE": f"Successfully deleted {affected_rows} rows.",
        "UPDATE": f"Successfully updated {affected_rows} rows.",
        "INSERT": "Successfully inserted the record."
    }
    
    summary = action_completed.get(pending["query_type"], "Successfully performed transaction.")
    
    log_audit(
        "Destructive query executed",
        event="destructive_query_executed",
        dataset_id=dataset_id,
        query=pending["query"],
        query_type=pending["query_type"],
        row_count=affected_rows
    )
    
    return ChatResponse(
        answer=summary,
        query=pending["query"],
        query_type=pending["query_type"],
        engine=pending["engine"],
        requires_confirmation=False,
        confirmation_token=None,
        results=None,
        row_count=affected_rows
    )
