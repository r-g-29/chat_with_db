"""
app/models/auth.py
──────────────────
Pydantic models for the /auth endpoints.
"""

from __future__ import annotations

from pydantic import BaseModel, Field


class SignupRequest(BaseModel):
    email: str = Field(..., pattern=r"^[\w\.-]+@[\w\.-]+\.\w+$", description="Valid email address")
    password: str = Field(..., min_length=6, description="Minimum 6 characters")
    first_name: str = Field(..., min_length=1, description="User's first name")
    last_name: str = Field(..., min_length=1, description="User's last name")


class LoginRequest(BaseModel):
    email: str = Field(..., pattern=r"^[\w\.-]+@[\w\.-]+\.\w+$", description="Valid email address")
    password: str


class AuthResponse(BaseModel):
    """Successful auth response."""
    user_id: str
    token: str | None = None
    requires_email_confirmation: bool = False


class AuthErrorResponse(BaseModel):
    """Structured error response for auth failures."""
    error: str
    detail: str
