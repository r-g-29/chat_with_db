"""
app/ingestion/csv.py
────────────────────
CsvIngester — loads CSV or Excel files into a DuckDB tenant database.

Strategy:
  - For .csv files   → duckdb.read_csv_auto()
  - For .xlsx/.xls   → pandas.read_excel() → DuckDB register → CREATE TABLE AS
  - Table name is derived from the filename stem (sanitised).

DuckDB's read_csv_auto() auto-detects separators, types, and headers,
making it an excellent fit for arbitrary CSV shapes.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path

import duckdb
import pandas as pd

from app.ingestion.base import IngestionError
from app.provisioning.base import ProvisionResult

logger = logging.getLogger(__name__)


def _safe_table_name(stem: str) -> str:
    """Convert a filename stem to a safe SQL identifier."""
    clean = re.sub(r"[^a-zA-Z0-9_]", "_", stem).strip("_")
    if not clean or clean[0].isdigit():
        clean = f"t_{clean}"
    return clean.lower()[:63]


class CsvIngester:
    """Loads CSV / Excel files into a DuckDB tenant database."""

    async def ingest(self, file_path: Path, provision: ProvisionResult) -> None:
        """
        Load *file_path* into the DuckDB database at *provision.connection_uri*.

        Args:
            file_path: Path to the uploaded .csv / .xlsx file.
            provision: ProvisionResult from DuckDBProvisioner.

        Raises:
            IngestionError: on load failure.
        """
        table_name = _safe_table_name(file_path.stem)
        db_path = provision["connection_uri"]
        suffix = file_path.suffix.lower()

        logger.info(
            "CSV ingestion: %s → table '%s' in DuckDB '%s'",
            file_path.name, table_name, db_path,
        )

        try:
            conn = duckdb.connect(db_path)

            if suffix == ".csv":
                self._load_csv(conn, file_path, table_name)
            elif suffix in (".xlsx", ".xls"):
                self._load_excel(conn, file_path, table_name)
            else:
                raise IngestionError(
                    f"Unsupported file type '{suffix}' for CsvIngester. "
                    "Expected .csv, .xlsx, or .xls."
                )

            row_count = conn.execute(f'SELECT COUNT(*) FROM "{table_name}"').fetchone()[0]
            logger.info("Loaded %d rows into table '%s'", row_count, table_name)

            if row_count == 0:
                conn.close()
                raise IngestionError(
                    f"Empty file: '{file_path.name}' produced 0 rows. "
                    "Please upload a file with at least one data row."
                )

            conn.close()

        except IngestionError:
            raise
        except Exception as exc:
            raise IngestionError(f"CSV ingestion failed: {exc}") from exc

    # ── Private helpers ───────────────────────────────────────────────────────

    def _load_csv(
        self, conn: duckdb.DuckDBPyConnection, file_path: Path, table_name: str
    ) -> None:
        """Use DuckDB's native CSV reader (auto-detects types and delimiters)."""
        conn.execute(
            f"""
            CREATE OR REPLACE TABLE "{table_name}" AS
            SELECT * FROM read_csv_auto('{file_path.as_posix()}', header=true);
            """
        )

    def _load_excel(
        self, conn: duckdb.DuckDBPyConnection, file_path: Path, table_name: str
    ) -> None:
        """
        Load Excel via pandas (openpyxl backend) then register as a DuckDB view.
        Using pandas here avoids native Excel parsing limitations in DuckDB.
        """
        df = pd.read_excel(file_path, engine="openpyxl")
        # Register the DataFrame as a DuckDB relation, then materialise as table
        conn.register("_excel_tmp", df)
        conn.execute(
            f'CREATE OR REPLACE TABLE "{table_name}" AS SELECT * FROM "_excel_tmp";'
        )
        conn.unregister("_excel_tmp")
