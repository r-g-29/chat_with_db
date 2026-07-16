"""
app/models/dataset.py
─────────────────────
Pydantic request/response models for /datasets endpoints.
Shapes match the shared API contract exactly.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


# ── Enums (as Literals to keep the contract in one place) ────────────────────

DbType = Literal["sql", "nosql", "csv"]
Engine = Literal["postgres", "mongo", "duckdb"]
DatasetStatus = Literal["processing", "ready", "failed"]


# ── Response models ───────────────────────────────────────────────────────────

class DatasetCreateResponse(BaseModel):
    """Returned immediately from POST /datasets (status is always 'processing')."""
    dataset_id: str
    db_type: DbType
    status: DatasetStatus = "processing"


class DatasetStatusResponse(BaseModel):
    """GET /datasets/{dataset_id}/status"""
    dataset_id: str
    status: DatasetStatus
    error: str | None = None


class DatasetSummary(BaseModel):
    """Single item inside GET /datasets response."""
    dataset_id: str
    dataset_name: str
    db_type: DbType
    status: DatasetStatus
    created_at: datetime | None = None


class DatasetListResponse(BaseModel):
    """GET /datasets"""
    datasets: list[DatasetSummary]
