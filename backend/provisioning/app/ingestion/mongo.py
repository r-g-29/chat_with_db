"""
app/ingestion/mongo.py
──────────────────────
MongoIngester — loads a MongoDB JSON export into an Atlas tenant database.

Supported input formats:
  - mongoexport --type=json (one JSON object per line / JSON array)
  - A single JSON file containing a dict: { "<collection>": [ ... ] }

The ingester iterates collections and calls insert_many() in batches
to avoid memory pressure on very large exports.
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path
from typing import Any, Generator

from pymongo import MongoClient
from pymongo.errors import BulkWriteError, OperationFailure

from app.ingestion.base import IngestionError
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)

_BATCH_SIZE = 500  # documents per insert_many() call


class MongoIngester:
    """Loads a JSON/BSON MongoDB export into an Atlas tenant database."""

    async def ingest(self, file_path: Path, provision: ProvisionResult) -> None:
        """
        Parse *file_path* and insert all documents into the tenant MongoDB DB.

        Args:
            file_path: Path to the uploaded JSON export file.
            provision: ProvisionResult from MongoAtlasProvisioner.

        Raises:
            IngestionError: on parse or insert failure.
        """
        db_name = provision["db_name"]
        logger.info("Mongo ingestion: %s → db '%s'", file_path.name, db_name)

        try:
            data = self._parse_export(file_path)
        except Exception as exc:
            raise IngestionError(f"Failed to parse MongoDB export: {exc}") from exc

        client: MongoClient | None = None
        try:
            client = MongoClient(provision["connection_uri"], serverSelectionTimeoutMS=10_000)
            db = client[db_name]

            # Wait for Atlas credentials to propagate (can take up to 20-30s)
            max_retries = 20
            for attempt in range(max_retries):
                try:
                    # Ping the specific database to trigger authentication
                    db.command("ping")
                    break
                except OperationFailure as e:
                    if "auth" in str(e).lower():
                        if attempt == max_retries - 1:
                            raise IngestionError(f"Atlas auth failed to propagate after {max_retries} attempts") from e
                        logger.info("Waiting for Atlas auth propagation (attempt %d/%d)...", attempt + 1, max_retries)
                        # We must use asyncio.sleep because this is an async method
                        import asyncio
                        await asyncio.sleep(2)
                    else:
                        raise

            for collection_name, documents in data.items():
                if not documents:
                    continue
                collection = db[collection_name]
                total = 0
                for batch in self._batched(documents):
                    try:
                        collection.insert_many(batch, ordered=False)
                        total += len(batch)
                    except BulkWriteError as bwe:
                        # Log details but continue — partial inserts are ok
                        logger.warning(
                            "Bulk write partial error on '%s': %s",
                            collection_name,
                            bwe.details,
                        )
                        total += bwe.details.get("nInserted", 0)

                logger.info("Inserted %d docs into collection '%s'", total, collection_name)

        except IngestionError:
            raise
        except Exception as exc:
            raise IngestionError(f"Mongo ingestion failed: {exc}") from exc
        finally:
            if client:
                client.close()

    # ── Private helpers ───────────────────────────────────────────────────────

    def _parse_export(self, file_path: Path) -> dict[str, list[dict]]:
        """
        Parse the JSON export file into a {collection_name: [documents]} dict.

        Handles two formats:
          1. { "collection_name": [ {...}, ... ] }   — multi-collection export
          2. A JSON array [ {...}, ... ]             — single collection (uses filename)
          3. NDJSON (one doc per line)               — single collection (uses filename)
        """
        text = file_path.read_text(encoding="utf-8", errors="replace").strip()

        # Try multi-collection object format first
        if text.startswith("{"):
            payload = json.loads(text)
            if all(isinstance(v, list) for v in payload.values()):
                return payload
            # It's a single document wrapped in braces — treat as one doc
            return {_safe_coll_name(file_path.stem): [payload]}

        # JSON array
        if text.startswith("["):
            docs = json.loads(text)
            return {_safe_coll_name(file_path.stem): docs}

        # NDJSON (newline-delimited JSON)
        docs = [json.loads(line) for line in text.splitlines() if line.strip()]
        return {_safe_coll_name(file_path.stem): docs}

    @staticmethod
    def _batched(
        documents: list[dict],
    ) -> Generator[list[dict], None, None]:
        for i in range(0, len(documents), _BATCH_SIZE):
            yield documents[i : i + _BATCH_SIZE]


def _safe_coll_name(stem: str) -> str:
    import re
    return re.sub(r"[^a-zA-Z0-9_]", "_", stem)[:120]
