"""
app/db/supabase.py
──────────────────
Async Supabase client (supabase-py v2).

The *service-role* client is used by backend services (bypasses RLS).
Expose it as a FastAPI dependency so it can be overridden in tests.
"""

from supabase import AsyncClient, acreate_client
from app.config import get_settings

_client: AsyncClient | None = None


async def get_supabase() -> AsyncClient:
    """
    Return (and lazily initialise) the async Supabase service-role client.

    FastAPI dependency — use via `Depends(get_supabase)`.
    """
    global _client
    if _client is None:
        settings = get_settings()
        _client = await acreate_client(
            settings.supabase_url,
            settings.supabase_service_key,
        )
    return _client
