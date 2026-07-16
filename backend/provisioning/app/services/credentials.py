"""
app/services/credentials.py
─────────────────────────────
Tenant credential storage and retrieval with application-layer encryption.

Encryption scheme:
  - Fernet (symmetric AES-128-CBC + HMAC-SHA256) from the `cryptography` library.
  - The key is a URL-safe base64-encoded 32-byte secret read from the
    ENCRYPTION_KEY environment variable.
  - The full credential dict is serialised to JSON → encrypted → stored as
    a base64url string in the `tenant_credentials.ciphertext` column.
  - Decryption is the reverse: fetch ciphertext → Fernet.decrypt() → JSON.

SECURITY NOTES:
  - Credentials are NEVER logged (not even at DEBUG level).
  - The plaintext dict is held in memory only for the duration of the call.
  - The ENCRYPTION_KEY must be rotated and all ciphertexts re-encrypted if
    compromised (standard Fernet key rotation procedure).
  - This is an application-layer defence; pair it with Supabase at-rest
    encryption and TLS in transit for defence in depth.

Public API:
  store_tenant_credentials(dataset_id, credentials, supabase) → None
  get_tenant_credentials(dataset_id, supabase) → TenantCredentials
"""

from __future__ import annotations

import json
import logging
from typing import TypedDict

from cryptography.fernet import Fernet, InvalidToken
from supabase import AsyncClient

from app.config import get_settings

logger = logging.getLogger(__name__)


# ── Credential shape ──────────────────────────────────────────────────────────

class TenantCredentials(TypedDict):
    """
    Decrypted connection details for a tenant database.

    Internal use ONLY — never serialise this into an API response.
    """
    engine:   str   # 'postgres' | 'mongo' | 'duckdb'
    host:     str   # hostname; empty string for DuckDB (local file)
    port:     int   # 0 for DuckDB / Mongo SRV (port encoded in URI)
    db_name:  str   # logical database / collection namespace name
    username: str   # scoped role; empty for DuckDB
    password: str   # scoped password; empty for DuckDB  ← never log this
    dsn:      str   # full connection URI                ← never log this


# ── Internal encryption helpers ───────────────────────────────────────────────

def _get_fernet() -> Fernet:
    """
    Instantiate a Fernet cipher from the ENCRYPTION_KEY setting.

    The key must be a URL-safe base64-encoded 32-byte secret.
    Generate one with:  python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    """
    key = get_settings().encryption_key
    if not key:
        raise RuntimeError(
            "ENCRYPTION_KEY is not set. "
            "Generate one with: python -c \"from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())\""
        )
    return Fernet(key.encode() if isinstance(key, str) else key)


def _encrypt(data: dict) -> str:
    """Serialise *data* to JSON and return a Fernet-encrypted base64url string."""
    plaintext = json.dumps(data, separators=(",", ":")).encode()
    token: bytes = _get_fernet().encrypt(plaintext)
    return token.decode()   # base64url string, safe to store as TEXT


def _decrypt(ciphertext: str) -> dict:
    """Decrypt a Fernet token and return the original dict."""
    try:
        plaintext = _get_fernet().decrypt(ciphertext.encode())
        return json.loads(plaintext)
    except InvalidToken as exc:
        raise ValueError(
            "Credential decryption failed — the ciphertext may be corrupt "
            "or encrypted with a different key."
        ) from exc


# ── Public API ────────────────────────────────────────────────────────────────

async def store_tenant_credentials(
    dataset_id: str,
    credentials: TenantCredentials,
    supabase: AsyncClient,
) -> None:
    """
    Encrypt *credentials* and upsert them into the tenant_credentials table.

    Args:
        dataset_id:  UUID of the dataset (primary key).
        credentials: TenantCredentials dict (plaintext in memory only).
        supabase:    Async Supabase service-role client.
    """
    ciphertext = _encrypt(dict(credentials))  # encrypt before any I/O

    await supabase.table("tenant_credentials").upsert(
        {"dataset_id": dataset_id, "ciphertext": ciphertext}
    ).execute()

    # Log only the dataset_id + engine — never the credentials themselves.
    logger.info(
        "Stored encrypted credentials for dataset %s (engine=%s)",
        dataset_id,
        credentials["engine"],
    )


async def get_tenant_credentials(
    dataset_id: str,
    supabase: AsyncClient,
) -> TenantCredentials:
    """
    Fetch and decrypt tenant credentials for *dataset_id*.

    Internal use ONLY — the result must never be returned in an API response.

    Args:
        dataset_id: UUID of the dataset.
        supabase:   Async Supabase service-role client.

    Returns:
        TenantCredentials with all connection details decrypted.

    Raises:
        KeyError:   if no credentials row exists for *dataset_id*.
        ValueError: if decryption fails (key mismatch / corrupt data).
    """
    resp = (
        await supabase.table("tenant_credentials")
        .select("ciphertext")
        .eq("dataset_id", dataset_id)
        .maybe_single()
        .execute()
    )

    if resp.data is None:
        raise KeyError(f"No credentials found for dataset_id={dataset_id!r}")

    ciphertext = resp.data["ciphertext"]
    credentials = _decrypt(ciphertext)

    # Validate the returned dict has required keys before returning
    required_keys = {"engine", "host", "port", "db_name", "username", "password", "dsn"}
    missing = required_keys - credentials.keys()
    if missing:
        raise ValueError(f"Decrypted credentials are missing keys: {missing}")

    return TenantCredentials(**credentials)  # type: ignore[misc]
