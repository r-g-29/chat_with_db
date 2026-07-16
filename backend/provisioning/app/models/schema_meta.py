"""
app/models/schema_meta.py
─────────────────────────
Pydantic models for the introspected schema — matches the
GET /datasets/{dataset_id}/schema contract exactly.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


Engine = Literal["postgres", "mongo", "duckdb"]


class ColumnMeta(BaseModel):
    name: str
    type: str
    primary_key: bool = False
    nullable: bool = True


class ForeignKeyMeta(BaseModel):
    column: str
    references_table: str
    references_column: str


class TableMeta(BaseModel):
    name: str
    columns: list[ColumnMeta]
    foreign_keys: list[ForeignKeyMeta] = []


class SchemaMetaResponse(BaseModel):
    """
    Full schema response returned from GET /datasets/{dataset_id}/schema
    and also written to the schema_metadata table in Supabase.
    """
    dataset_id: str
    engine: Engine
    tables: list[TableMeta]

    def to_jsonb(self) -> dict:
        """Serialise to a plain dict suitable for Supabase JSONB storage."""
        return self.model_dump()
