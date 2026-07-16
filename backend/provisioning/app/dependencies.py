"""
app/dependencies.py
───────────────────
Shared FastAPI dependencies:
  - get_current_user  → validates Supabase Auth JWT, returns user_id (str)
"""

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import AsyncClient

from app.db.supabase import get_supabase

_bearer = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
    supabase: AsyncClient = Depends(get_supabase),
) -> str:
    """
    Validate the Bearer token via Supabase Auth and return the user_id (UUID str).

    Raises HTTP 401 if the token is missing, expired, or invalid.
    """
    token = credentials.credentials
    try:
        response = await supabase.auth.get_user(token)
        if response.user is None:
            raise ValueError("No user returned")
        return str(response.user.id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired token: {exc}",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
