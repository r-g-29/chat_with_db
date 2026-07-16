"""
app/db/supabase.py
------------------
Async Supabase clients (supabase-py v2).

Two clients are exposed:
  - get_supabase()      -> service-role client (bypasses RLS, used by backend services)
  - get_supabase_anon() -> anon-key client (used for auth sign_up / sign_in flows)
"""

from supabase import AsyncClient, acreate_client
from app.config import get_settings

_client: AsyncClient | None = None
_anon_client: AsyncClient | None = None


async def get_supabase() -> AsyncClient:
    """
    Return (and lazily initialise) the async Supabase service-role client.

    FastAPI dependency -- use via `Depends(get_supabase)`.
    """
    global _client
    if _client is None:
        settings = get_settings()
        _client = await acreate_client(
            settings.supabase_url,
            settings.supabase_service_key,
        )
    return _client


async def get_supabase_anon() -> AsyncClient:
    """
    Return (and lazily initialise) the async Supabase anon-key client.

    Used for user-facing auth flows (sign_up, sign_in_with_password)
    where the service-role key must NOT be used.

    FastAPI dependency -- use via `Depends(get_supabase_anon)`.
    """
    global _anon_client
    if _anon_client is None:
        settings = get_settings()
        _anon_client = await acreate_client(
            settings.supabase_url,
            settings.supabase_anon_key,
        )
    return _anon_client

