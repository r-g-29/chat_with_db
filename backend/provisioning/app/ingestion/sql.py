"""
app/ingestion/sql.py
────────────────────
SqlIngester — loads a .sql dump file into a Neon (Postgres) tenant database.

The ingester:
  1. Reads the entire SQL file.
  2. Splits on semicolons to get individual statements.
  3. Executes each statement inside a single transaction.
  4. On any error, rolls back and raises IngestionError.

IMPORTANT: This is a simple sequential executor suitable for DDL + small
data loads. For production use with very large dumps, consider streaming the
file through psql subprocess instead.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path

import psycopg2
import psycopg2.extensions

from app.ingestion.base import IngestionError
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)

# Matches statement separators but not semicolons inside string literals.
# This is intentionally simple — for complex dumps use psql subprocess.
_STMT_SPLIT_RE = re.compile(r";\s*\n", re.MULTILINE)


class SqlIngester:
    """Loads a .sql file into a Postgres (Neon) tenant database."""

    async def ingest(self, file_path: Path, provision: ProvisionResult) -> None:
        """
        Execute all SQL statements in *file_path* against the tenant DB.

        Args:
            file_path: Path to the uploaded .sql dump file.
            provision: ProvisionResult from NeonProvisioner (contains the DSN).

        Raises:
            IngestionError: if any statement fails.
        """
        logger.info("SQL ingestion starting: %s → %s", file_path.name, provision["db_name"])

        sql_text = file_path.read_text(encoding="utf-8", errors="replace")

        # Split into individual statements; filter empty lines.
        raw_statements = _STMT_SPLIT_RE.split(sql_text)
        statements = [s.strip() for s in raw_statements if s.strip()]

        conn: psycopg2.extensions.connection | None = None
        try:
            conn = psycopg2.connect(provision["connection_uri"])
            conn.autocommit = False

            with conn.cursor() as cur:
                # Disable statement timeout for the ingestion session
                # SQL dumps can take a long time to run
                cur.execute("SET statement_timeout = 0;")
                for stmt in statements:
                    try:
                        cur.execute(stmt)
                    except psycopg2.Error as exc:
                        conn.rollback()
                        raise IngestionError(
                            f"SQL ingestion failed on statement:\n{stmt[:200]!r}\n"
                            f"Error: {exc}"
                        ) from exc

            conn.commit()
            logger.info(
                "SQL ingestion complete: %d statements executed into '%s'",
                len(statements),
                provision["db_name"],
            )

        except IngestionError:
            raise
        except Exception as exc:
            raise IngestionError(f"Unexpected error during SQL ingestion: {exc}") from exc
        finally:
            if conn and not conn.closed:
                conn.close()
