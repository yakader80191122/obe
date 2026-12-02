from datetime import datetime, timedelta, timezone
import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import SESSION_COOKIE, get_current_user
from app.config import get_settings
from app.db import get_session
from app.models import College, PasswordResetToken, User
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    ResetPasswordRequest,
    UserOut,
)
from app.security import SESSION_MAX_AGE_SECONDS, hash_password, sign_session, verify_password
from app.services.institution import resolve_user_access_context
from app.services.notifications import send_notification
from app.services.saas import record_audit_log

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=UserOut)
async def login(
    body: LoginRequest,
    response: Response,
    session: AsyncSession = Depends(get_session),
) -> dict:
    result = await session.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if (
        user is None
        or not verify_password(body.password, user.password_hash)
        or not user.is_active
    ):
        await record_audit_log(
            session,
            action="LOGIN_FAILED",
            entity_type="auth",
            actor_email=str(body.email),
            college_id=user.college_id if user else None,
            severity="SECURITY",
            details="Invalid credentials or inactive account",
            commit=True,
        )
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")
    await record_audit_log(
        session,
        action="LOGIN_SUCCESS",
        entity_type="auth",
        actor_user=user,
        college_id=user.college_id,
        severity="INFO",
        details=f"Signed in ({user.role.value})",
        commit=True,
    )
    settings = get_settings()
    token = sign_session(user.id)
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        samesite=settings.effective_cookie_samesite,
        secure=settings.effective_cookie_secure,
    )
    college_name = None
    college_code = None
    college_vision = None
    college_mission = None
    if user.college_id:
        c = await session.get(College, user.college_id)
        if c:
            college_name = c.name
            college_code = c.code
            college_vision = c.vision
            college_mission = c.mission

    ctx = await resolve_user_access_context(session, user)

    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "college_id": user.college_id,
        "college_name": college_name,
        "college_code": college_code,
        "college_vision": college_vision,
        "college_mission": college_mission,
        "access_token": token,
        **ctx,
    }


@router.post("/logout")
async def logout(response: Response) -> dict[str, str]:
    settings = get_settings()
    response.delete_cookie(
        SESSION_COOKIE,
        httponly=True,
        samesite=settings.effective_cookie_samesite,
        secure=settings.effective_cookie_secure,
    )
    return {"status": "logged out"}


@router.get("/me", response_model=UserOut)
async def me(
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> dict:
    college_name = None
    college_code = None
    college_logo_url = None
    college_primary_color = None
    college_vision = None
    college_mission = None
    if user.college_id:
        c = await session.get(College, user.college_id)
        if c:
            college_name = c.name
            college_code = c.code
            college_logo_url = c.logo_url
            college_primary_color = c.primary_color
            college_vision = c.vision
            college_mission = c.mission

    ctx = await resolve_user_access_context(session, user)

    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "college_id": user.college_id,
        "is_active": user.is_active,
        "college_name": college_name,
        "college_code": college_code,
        "college_logo_url": college_logo_url,
        "college_primary_color": college_primary_color,
        "college_vision": college_vision,
        "college_mission": college_mission,
        **ctx,
    }


def _hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


@router.post("/forgot-password")
async def forgot_password(
    body: ForgotPasswordRequest,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Issue a time-limited single-use password reset token without leaking account existence."""
    settings = get_settings()
    normalized_email = str(body.email).strip().lower()
    user = (
        await session.execute(select(User).where(func.lower(User.email) == normalized_email))
    ).scalar_one_or_none()

    dev_token: str | None = None
    if user is not None and user.is_active:
        raw_token = secrets.token_urlsafe(32)
        expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
        session.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=_hash_reset_token(raw_token),
                expires_at=expires_at,
            )
        )
        reset_link = f"{settings.frontend_url.rstrip('/')}/forgot-password?token={raw_token}"
        await send_notification(
            session,
            recipient=user.email,
            subject="CampusPulse Password Reset Instructions",
            body=f"Use the single-use reset link (valid 1 hour): {reset_link}\nToken: {raw_token}",
            college_id=user.college_id,
            channel="EMAIL",
        )
        await record_audit_log(
            session,
            action="PASSWORD_RESET_REQUESTED",
            entity_type="auth",
            actor_user=user,
            college_id=user.college_id,
            severity="INFO",
        )
        await session.commit()
        if settings.is_dev:
            dev_token = raw_token

    out: dict = {
        "status": "ok",
        "message": "If an active account matches that email, password reset instructions have been issued.",
    }
    if dev_token is not None:
        out["dev_reset_token"] = dev_token
    return out


@router.post("/reset-password")
async def reset_password(
    body: ResetPasswordRequest,
    session: AsyncSession = Depends(get_session),
) -> dict[str, str]:
    """Verify single-use reset token and update password hash."""
    token_hash = _hash_reset_token(body.token.strip())
    record = (
        await session.execute(
            select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
        )
    ).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if record is None or record.used_at is not None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or already used reset token")

    exp = record.expires_at if record.expires_at.tzinfo else record.expires_at.replace(tzinfo=timezone.utc)
    if exp < now:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Reset token has expired")

    user = await session.get(User, record.user_id)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Account is inactive or unavailable")

    user.password_hash = hash_password(body.new_password)
    record.used_at = now
    await record_audit_log(
        session,
        action="PASSWORD_RESET_COMPLETED",
        entity_type="auth",
        actor_user=user,
        college_id=user.college_id,
        severity="SECURITY",
    )
    await session.commit()
    return {"status": "password_reset_complete"}
