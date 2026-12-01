from fastapi import Cookie, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import User, UserRoleAssignment
from app.security import read_session

SESSION_COOKIE = "obe_session"


async def get_current_user(
    obe_session: str | None = Cookie(default=None),
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
) -> User:
    token = obe_session
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    uid = read_session(token) if token else None
    if uid is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    user = await session.get(User, uid)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")

    # Hydrate dynamic custom role binding if present (without breaking legacy users)
    user._portal_scope = None
    user._custom_permissions = None
    user._linked_student_id = None
    if user.college_id is not None:
        assignment = (
            await session.execute(
                select(UserRoleAssignment).where(
                    UserRoleAssignment.user_id == user.id,
                    UserRoleAssignment.tenant_id == user.college_id,
                )
            )
        ).scalar_one_or_none()
        if assignment and assignment.tenant_role is not None:
            user._portal_scope = assignment.tenant_role.portal_scope
            user._custom_permissions = list(assignment.tenant_role.permissions or [])
            user._linked_student_id = assignment.linked_student_id

    return user
