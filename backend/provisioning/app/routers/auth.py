"""
app/routers/auth.py
───────────────────
Authentication endpoints using Supabase Auth.

POST /auth/signup  -> create a new user, return { user_id, token }
POST /auth/login   -> sign in, return { user_id, token }

Both endpoints use the *anon-key* Supabase client (not service-role)
because Supabase Auth sign_up / sign_in_with_password require anon-key auth.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from supabase import AsyncClient

from app.db.supabase import get_supabase_anon
from app.main import limiter
from app.models.auth import (
    AuthErrorResponse,
    AuthResponse,
    LoginRequest,
    SignupRequest,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


# ─────────────────────────────────────────────────────────────────────────────
# POST /auth/signup
# ─────────────────────────────────────────────────────────────────────────────
@router.post(
    "/signup",
    status_code=status.HTTP_201_CREATED,
    response_model=AuthResponse,
    responses={
        409: {"model": AuthErrorResponse, "description": "Email already registered"},
        422: {"model": AuthErrorResponse, "description": "Invalid email or password"},
    },
    summary="Register a new user",
)
@limiter.limit("5/minute")
async def signup(
    request: Request,
    body: SignupRequest,
    supabase: AsyncClient = Depends(get_supabase_anon),
) -> AuthResponse:
    """
    Create a new user account via Supabase Auth.

    If "Confirm email" is enabled in Supabase, ``token`` will be ``null``
    and ``requires_email_confirmation`` will be ``true``.
    """
    try:
        response = await supabase.auth.sign_up(
            {
                "email": body.email, 
                "password": body.password,
                "options": {
                    "data": {
                        "first_name": body.first_name,
                        "last_name": body.last_name,
                    }
                }
            }
        )
    except Exception as exc:
        _handle_auth_error(exc, context="signup")

    user = response.user
    session = response.session

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unexpected: Supabase returned no user object.",
        )

    # Supabase returns a user with identities=[] when the email is already
    # registered (instead of raising an error in some configurations).
    if not user.identities:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error": "email_already_exists",
                "detail": "An account with this email already exists.",
            },
        )

    user_id = str(user.id)

    # If email confirmation is required, session will be None.
    if session is None:
        logger.info("Signup succeeded for %s (email confirmation pending)", user_id)
        return AuthResponse(
            user_id=user_id,
            token=None,
            requires_email_confirmation=True,
        )

    logger.info("Signup succeeded for %s", user_id)
    return AuthResponse(
        user_id=user_id,
        token=session.access_token,
    )


# ─────────────────────────────────────────────────────────────────────────────
# POST /auth/login
# ─────────────────────────────────────────────────────────────────────────────
@router.post(
    "/login",
    response_model=AuthResponse,
    responses={
        401: {"model": AuthErrorResponse, "description": "Invalid credentials"},
    },
    summary="Log in with email and password",
)
@limiter.limit("5/minute")
async def login(
    request: Request,
    body: LoginRequest,
    supabase: AsyncClient = Depends(get_supabase_anon),
) -> AuthResponse:
    """
    Authenticate an existing user and return a fresh JWT.

    Error responses are deliberately vague to prevent email enumeration.
    """
    try:
        response = await supabase.auth.sign_in_with_password(
            {"email": body.email, "password": body.password}
        )
    except Exception:
        # Deliberately generic -- do not reveal whether email exists or
        # password was wrong. This is a basic anti-enumeration practice.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error": "invalid_credentials",
                "detail": "Incorrect email or password.",
            },
        )

    user_id = str(response.user.id)
    logger.info("Login succeeded for %s", user_id)
    return AuthResponse(
        user_id=user_id,
        token=response.session.access_token,
    )


# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────
def _handle_auth_error(exc: Exception, *, context: str) -> None:
    """
    Map Supabase auth exceptions to clean HTTP error responses.
    """
    msg = str(exc).lower()

    if "user already registered" in msg or "already been registered" in msg:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error": "email_already_exists",
                "detail": "An account with this email already exists.",
            },
        ) from exc

    if "password" in msg and ("short" in msg or "weak" in msg or "characters" in msg):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "error": "invalid_password",
                "detail": str(exc),
            },
        ) from exc

    if "invalid" in msg and "email" in msg:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "error": "invalid_email",
                "detail": str(exc),
            },
        ) from exc

    if "rate limit" in msg:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "error": "rate_limit_exceeded",
                "detail": "Too many requests. Please try again later.",
            },
        ) from exc

    # Fallback -- unexpected error
    logger.error("Unexpected Supabase auth error during %s: %s", context, exc)
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=f"Authentication service error: {exc}",
    ) from exc
