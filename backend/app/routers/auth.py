from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import SESSION_COOKIE, get_current_user
from app.config import get_settings
from app.db import get_session
from app.models import College, User
from app.schemas.auth import LoginRequest, UserOut
from app.security import SESSION_MAX_AGE_SECONDS, sign_session, verify_password
from app.services.institution import resolve_user_access_context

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
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")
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
