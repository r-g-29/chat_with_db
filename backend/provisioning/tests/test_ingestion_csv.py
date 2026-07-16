"""
tests/test_ingestion_csv.py
────────────────────────────
Unit tests for CsvIngester using real DuckDB + temp files.
DuckDB is an in-process library so no mocking is needed.
"""

from __future__ import annotations

from pathlib import Path

import duckdb
import pytest

from app.ingestion.csv import CsvIngester, _safe_table_name
from app.ingestion.base import IngestionError
from app.provisioning.base import ProvisionResult


# ── Table name helper ─────────────────────────────────────────────────────────

def test_safe_table_name_cleans_special_chars():
    assert _safe_table_name("my-data.csv") == "my_data_csv"


def test_safe_table_name_prepends_t_for_digit_start():
    result = _safe_table_name("123_data")
    assert not result[0].isdigit()


def test_safe_table_name_max_length():
    result = _safe_table_name("x" * 100)
    assert len(result) <= 63


# ── CSV ingestion ─────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_csv_ingest_creates_table(tmp_path: Path, sample_csv_file: Path):
    """
    CsvIngester should create a table in the DuckDB file with the correct row count.
    """
    db_path = tmp_path / "test.duckdb"
    provision = ProvisionResult(
        db_name="test",
        username="",
        password="",
        connection_uri=str(db_path),
    )

    ingester = CsvIngester()
    await ingester.ingest(sample_csv_file, provision)

    conn = duckdb.connect(str(db_path))
    tables = conn.execute("SHOW TABLES").fetchall()
    table_names = [t[0] for t in tables]
    assert "sample" in table_names

    row_count = conn.execute("SELECT COUNT(*) FROM sample").fetchone()[0]
    assert row_count == 3
    conn.close()


@pytest.mark.asyncio
async def test_csv_ingest_unsupported_extension_raises(tmp_path: Path):
    """Uploading a .txt file to CsvIngester should raise IngestionError."""
    txt_file = tmp_path / "bad.txt"
    txt_file.write_text("not,a,csv")
    db_path = tmp_path / "test.duckdb"
    provision = ProvisionResult(
        db_name="test", username="", password="", connection_uri=str(db_path)
    )
    ingester = CsvIngester()
    with pytest.raises(IngestionError, match="Unsupported file type"):
        await ingester.ingest(txt_file, provision)


# ── Excel ingestion ───────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_xlsx_ingest_creates_table(tmp_path: Path):
    """
    CsvIngester should load an Excel file via pandas into DuckDB.
    Requires openpyxl to be installed.
    """
    import pandas as pd

    # Create a minimal xlsx file
    xlsx_path = tmp_path / "sample_data.xlsx"
    df = pd.DataFrame({"product": ["A", "B"], "price": [10.0, 20.0]})
    df.to_excel(xlsx_path, index=False)

    db_path = tmp_path / "test_xlsx.duckdb"
    provision = ProvisionResult(
        db_name="test", username="", password="", connection_uri=str(db_path)
    )

    ingester = CsvIngester()
    await ingester.ingest(xlsx_path, provision)

    conn = duckdb.connect(str(db_path))
    row_count = conn.execute("SELECT COUNT(*) FROM sample_data").fetchone()[0]
    assert row_count == 2
    conn.close()
