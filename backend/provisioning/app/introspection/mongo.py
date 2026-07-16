"""
app/introspection/mongo.py
──────────────────────────
MongoIntrospector — samples MongoDB collections and infers a schema.

Strategy:
  - For each collection, fetch a sample of up to `_SAMPLE_SIZE` documents.
  - Walk all sampled documents to collect the superset of field names + inferred types.
  - MongoDB has no foreign keys or primary keys in the traditional sense, but
    we surface `_id` as the primary key equivalent.

Returns a SchemaMetaResponse (treating collections as "tables").
"""

from __future__ import annotations

import logging
from typing import Any

from pymongo import MongoClient

from app.models.schema_meta import (
    ColumnMeta,
    SchemaMetaResponse,
    TableMeta,
)
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)

_SAMPLE_SIZE = 100   # docs sampled per collection for type inference


def _infer_bson_type(value: Any) -> str:
    """Map a Python value to a human-readable BSON type name."""
    type_map = {
        int: "int",
        float: "double",
        str: "string",
        bool: "boolean",
        bytes: "binary",
        list: "array",
        dict: "object",
    }
    for py_type, name in type_map.items():
        if isinstance(value, py_type):
            return name
    # Handle bson types (ObjectId, datetime, Decimal128, etc.)
    cls_name = type(value).__name__.lower()
    return cls_name if cls_name else "mixed"


class MongoIntrospector:
    """Samples MongoDB collections and produces a SchemaMetaResponse."""

    async def introspect(
        self, dataset_id: str, provision: ProvisionResult
    ) -> SchemaMetaResponse:
        """
        Connect to the tenant MongoDB and infer schema from sampled documents.
        """
        db_name = provision["db_name"]
        logger.info("Introspecting MongoDB schema for dataset %s (db=%s)", dataset_id, db_name)

        client = MongoClient(provision["connection_uri"], serverSelectionTimeoutMS=10_000)
        try:
            db = client[db_name]
            collection_names = db.list_collection_names()

            tables: list[TableMeta] = []
            for coll_name in sorted(collection_names):
                table_meta = self._introspect_collection(db[coll_name], coll_name)
                tables.append(table_meta)
        finally:
            client.close()

        return SchemaMetaResponse(dataset_id=dataset_id, engine="mongo", tables=tables)

    # ── Private helpers ───────────────────────────────────────────────────────

    def _introspect_collection(self, collection, coll_name: str) -> TableMeta:
        """Sample documents from a collection and infer field types."""
        docs = list(collection.find({}, limit=_SAMPLE_SIZE))
        if not docs:
            return TableMeta(name=coll_name, columns=[])

        # Collect all field names and pick the most common type per field
        field_types: dict[str, dict[str, int]] = {}

        for doc in docs:
            for field, value in doc.items():
                if field not in field_types:
                    field_types[field] = {}
                inferred = _infer_bson_type(value)
                field_types[field][inferred] = field_types[field].get(inferred, 0) + 1

        columns: list[ColumnMeta] = []
        for field, type_counts in field_types.items():
            dominant_type = max(type_counts, key=type_counts.__getitem__)
            columns.append(
                ColumnMeta(
                    name=field,
                    type=dominant_type,
                    primary_key=(field == "_id"),
                    nullable=(field != "_id"),
                )
            )

        return TableMeta(name=coll_name, columns=columns, foreign_keys=[])
