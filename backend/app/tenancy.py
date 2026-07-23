from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.enums import Role
from app.models import User


def get_tenant_id(user: User = Depends(get_current_user)) -> int:
    if user.role == Role.SUPER_ADMIN or user.college_id is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Super Admin has no tenant scope; use the /colleges API",
        )
    return user.college_id


def require_roles(*roles: Role) -> Callable[[User], Coroutine[Any, Any, User]]:
    async def _dep(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role")
        return user

    return _dep


def scoped(stmt, model, tenant_id: int):
    """Apply the mandatory tenant filter to a select() statement."""
    return stmt.where(model.tenant_id == tenant_id)


async def require_owned(session: AsyncSession, model, obj_id: int, tenant_id: int):
    """Fetch a tenant-owned row by id, filtered to the caller's tenant. 404 if absent."""
    obj = (
        await session.execute(scoped(select(model), model, tenant_id).where(model.id == obj_id))
    ).scalar_one_or_none()
    if obj is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{model.__name__} not found")
    return obj


async def require_course_access(session: AsyncSession, course_id: int, user: User, tenant_id: int) -> None:
    """Enforce that Faculty callers can only access courses assigned to them."""
    if user.role != Role.FACULTY:
        return
    from app.models.access import CourseAssignment
    stmt = (
        scoped(select(CourseAssignment), CourseAssignment, tenant_id)
        .where(CourseAssignment.user_id == user.id, CourseAssignment.course_id == course_id)
    )
    assigned = (await session.execute(stmt)).scalar_one_or_none()
    if assigned is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Faculty member is not assigned to this course",
        )

