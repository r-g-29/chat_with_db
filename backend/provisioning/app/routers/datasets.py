"""
app/routers/datasets.py
────────────────────────
All /datasets routes. Implements the API contract from docs/api-contract.md.

Route ownership: Person C (Data / Infra)

POST   /datasets                        → provision + ingest (background)
GET    /datasets                        → list user's datasets
GET    /datasets/{dataset_id}/status    → poll ingestion status
GET    /datasets/{dataset_id}/schema    → fetch extracted schema
"""

from __future__ import annotations

import logging
import tempfile
import uuid
from pathlib import Path
from typing import Annotated

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Request,
    UploadFile,
    status,
)

from app.main import limiter
from app.config import get_settings
from supabase import AsyncClient

from app.db.supabase import get_supabase
from app.dependencies import get_current_user
from app.models.dataset import (
    DatasetCreateResponse,
    DatasetListResponse,
    DatasetStatusResponse,
    DatasetSummary,
    DbType,
)
from app.models.schema_meta import SchemaMetaResponse
from app.services import dataset_service
from app.services.supabase_writer import SupabaseWriter

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/datasets", tags=["datasets"])

# ── Allowed file extensions per db_type ──────────────────────────────────────
_ALLOWED_EXTENSIONS: dict[str, set[str]] = {
    "sql":   {".sql"},
    "nosql": {".json", ".bson"},
    "csv":   {".csv", ".xlsx", ".xls"},
}

# ── Engine mapping ────────────────────────────────────────────────────────────
_ENGINE_MAP: dict[str, str] = {
    "sql":   "postgres",
    "nosql": "mongo",
    "csv":   "duckdb",
}

# ── Max upload size (50 MB) ───────────────────────────────────────────────────
_MAX_UPLOAD_BYTES = 50 * 1024 * 1024


# ─────────────────────────────────────────────────────────────────────────────
# POST /datasets
# ─────────────────────────────────────────────────────────────────────────────
@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=DatasetCreateResponse,
    summary="Upload a file and provision a tenant database",
)
@limiter.limit("10/minute")
async def create_dataset(
    request: Request,
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile, File(description="SQL dump, CSV, XLSX, or MongoDB JSON export")],
    db_type: Annotated[DbType, Form(description="'sql' | 'nosql' | 'csv'")],
    dataset_name: Annotated[str, Form(description="Human-friendly label for this dataset")],
    user_id: str = Depends(get_current_user),
    supabase: AsyncClient = Depends(get_supabase),
) -> DatasetCreateResponse:
    """
    Upload a data file and kick off the async provision → ingest → introspect pipeline.

    Returns immediately with `status: processing`. Poll /datasets/{id}/status.
    """
    # ── Validate file extension ───────────────────────────────────────────────
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in _ALLOWED_EXTENSIONS.get(db_type, set()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"File extension '{suffix}' is not valid for db_type='{db_type}'. "
                f"Allowed: {sorted(_ALLOWED_EXTENSIONS[db_type])}"
            ),
        )

    # ── Read and size-check upload ────────────────────────────────────────────
    contents = await file.read()
    if len(contents) > _MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File too large. Maximum size is {_MAX_UPLOAD_BYTES // (1024*1024)} MB.",
        )

    # ── Persist to a temp file (background task needs a file path) ────────────
    dataset_id = str(uuid.uuid4())
    tmp_dir = Path(tempfile.gettempdir()) / "chatdb_uploads"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    tmp_file = tmp_dir / f"{dataset_id}{suffix}"
    tmp_file.write_bytes(contents)

    # ── Create the initial 'processing' record in Supabase ───────────────────
    writer = SupabaseWriter(supabase)
    await writer.create_dataset_record(
        dataset_id=dataset_id,
        user_id=user_id,
        dataset_name=dataset_name,
        db_type=db_type,
        engine=_ENGINE_MAP[db_type],
    )

    # ── Fire the background pipeline ─────────────────────────────────────────
    background_tasks.add_task(
        dataset_service.run_pipeline,
        dataset_id=dataset_id,
        user_id=user_id,
        db_type=db_type,
        file_path=tmp_file,
        supabase=supabase,
    )

    logger.info("Dataset %s created for user %s (db_type=%s)", dataset_id, user_id, db_type)
    return DatasetCreateResponse(dataset_id=dataset_id, db_type=db_type, status="processing")


# ─────────────────────────────────────────────────────────────────────────────
# GET /datasets
# ─────────────────────────────────────────────────────────────────────────────
@router.get(
    "",
    response_model=DatasetListResponse,
    summary="List all datasets for the current user",
)
@limiter.limit("30/minute")
async def list_datasets(
    request: Request,
    user_id: str = Depends(get_current_user),
    supabase: AsyncClient = Depends(get_supabase),
) -> DatasetListResponse:
    writer = SupabaseWriter(supabase)
    rows = await writer.list_datasets(user_id)
    return DatasetListResponse(
        datasets=[DatasetSummary(**row) for row in rows]
    )


# ─────────────────────────────────────────────────────────────────────────────
# GET /datasets/{dataset_id}/status
# ─────────────────────────────────────────────────────────────────────────────
@router.get(
    "/{dataset_id}/status",
    response_model=DatasetStatusResponse,
    summary="Poll ingestion status for a dataset",
)
@limiter.limit("30/minute")
async def get_dataset_status(
    request: Request,
    dataset_id: str,
    user_id: str = Depends(get_current_user),
    supabase: AsyncClient = Depends(get_supabase),
) -> DatasetStatusResponse:
    writer = SupabaseWriter(supabase)
    row = await writer.get_dataset_status(dataset_id, user_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    return DatasetStatusResponse(
        dataset_id=row["dataset_id"],
        status=row["status"],
        error=row.get("error_message"),
    )


# ─────────────────────────────────────────────────────────────────────────────
# GET /datasets/{dataset_id}/schema
# ─────────────────────────────────────────────────────────────────────────────
@router.get(
    "/{dataset_id}/schema",
    response_model=SchemaMetaResponse,
    summary="Fetch the extracted schema metadata for a dataset",
)
@limiter.limit("30/minute")
async def get_dataset_schema(
    request: Request,
    dataset_id: str,
    user_id: str = Depends(get_current_user),
    supabase: AsyncClient = Depends(get_supabase),
) -> SchemaMetaResponse:
    writer = SupabaseWriter(supabase)
    schema_dict = await writer.get_schema(dataset_id, user_id)

    if schema_dict is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Schema not found. The dataset may still be processing or may not exist.",
        )
    return SchemaMetaResponse(**schema_dict)


# ─────────────────────────────────────────────────────────────────────────────
# POST /datasets/{dataset_id}/execute
# ─────────────────────────────────────────────────────────────────────────────
from pydantic import BaseModel
from typing import Union, Any

class ExecuteRequest(BaseModel):
    query: Union[str, dict]
    engine: str

@router.post(
    "/{dataset_id}/execute",
    summary="Internal endpoint to execute a query against a dataset",
)
@limiter.limit("20/minute")
async def execute_dataset_query(
    request: Request,
    dataset_id: str,
    payload: ExecuteRequest,
    x_internal_key: str | None = Header(None, alias="X-Internal-Key"),
    user_id: str = Depends(get_current_user),
    supabase: AsyncClient = Depends(get_supabase),
) -> list[dict[str, Any]]:
    # Fix #7: Validate internal API key — only the API service may call /execute
    settings = get_settings()
    if settings.internal_execute_key:
        if not x_internal_key or x_internal_key != settings.internal_execute_key:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: invalid or missing internal key.",
            )
    from app.services.execution import execute_query
    
    writer = SupabaseWriter(supabase)
    dataset_row = await writer.get_dataset(dataset_id, user_id)
    if dataset_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found or you do not have permission.",
        )
        
    try:
        results = await execute_query(dataset_id, payload.query, supabase)
        return results
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


# ─────────────────────────────────────────────────────────────────────────────
# DELETE /datasets/{dataset_id}
# ─────────────────────────────────────────────────────────────────────────────
@router.delete(
    "/{dataset_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a dataset, tearing down its infrastructure",
)
@limiter.limit("10/minute")
async def delete_dataset(
    request: Request,
    dataset_id: str,
    user_id: str = Depends(get_current_user),
    supabase: AsyncClient = Depends(get_supabase),
) -> None:
    """
    Delete a dataset.
    1. Fetches the dataset to verify ownership and db_type.
    2. Calls the provisioner teardown() to drop the DB/User from Neon/Mongo.
    3. Deletes the dataset record from Supabase (cascading to credentials/schema).
    """
    writer = SupabaseWriter(supabase)
    
    # 1. Verify ownership and get db_type
    dataset_row = await writer.get_dataset(dataset_id, user_id)
    if dataset_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found or you do not have permission to delete it.",
        )
    
    db_type = dataset_row["db_type"]
    
    # 2. Teardown infrastructure (Neon / Mongo)
    try:
        provisioner = dataset_service._pick_provisioner(db_type)
        logger.info("Tearing down infrastructure for dataset %s (%s)", dataset_id, db_type)
        await provisioner.teardown(dataset_id)
    except Exception as exc:
        logger.error("Failed to teardown infrastructure for dataset %s: %s", dataset_id, exc)
        # We proceed to delete the record in Supabase anyway, so the user isn't stuck 
        # with an undeletable zombie record if the provider API flakes.
        pass

    # 3. Delete from Supabase
    await writer.delete_dataset(dataset_id, user_id)

