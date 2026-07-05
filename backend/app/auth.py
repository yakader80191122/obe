from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import User
from app.security import read_session

SESSION_COOKIE = "obe_session"


async def get_current_user(
    obe_session: str | None = Cookie(default=None),
    session: AsyncSession = Depends(get_session),
) -> User:
    uid = read_session(obe_session) if obe_session else None
    if uid is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    user = await session.get(User, uid)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return user
