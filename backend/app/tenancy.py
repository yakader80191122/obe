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


def require_roles(*roles: Role, perm: str | None = None) -> Callable[[User], Coroutine[Any, Any, User]]:
    async def _dep(user: User = Depends(get_current_user)) -> User:
        portal_scope = getattr(user, "_portal_scope", None)
        custom_perms = getattr(user, "_custom_permissions", None) or []

        # Portal Student/Parent accounts cannot access Staff endpoints via legacy enum fallback
        if portal_scope in ("STUDENT", "PARENT"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Student/Parent portal cannot access staff endpoints")

        # Dynamic ADMIN custom role grants IQAC-equivalent access within tenant
        if portal_scope == "ADMIN" and Role.IQAC in roles:
            return user

        # Custom staff roles (e.g., Librarian, Finance Officer, Transport Manager) use granular permissions
        if portal_scope == "CUSTOM_STAFF" and Role.SUPER_ADMIN not in roles:
            if perm and check_permission_in_list(custom_perms, perm):
                return user
            if check_permission_in_list(custom_perms, "obe.academics.manage"):
                return user
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Custom role lacks permission for this module")

        if user.role not in roles and user.role != Role.SUPER_ADMIN:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role")
        return user

    return _dep


def check_permission_in_list(permissions: list[str], required_key: str) -> bool:
    """Verify exact permission match, module wildcard (`module.*`), or global wildcard (`*`)."""
    if "*" in permissions:
        return True
    if required_key in permissions:
        return True
    module_prefix = required_key.split(".", 1)[0]
    if f"{module_prefix}.*" in permissions:
        return True
    return False


def user_has_permission(user: User, *permission_keys: str) -> bool:
    """Evaluate dynamic custom role permissions OR legacy Role fallback."""
    if user.role == Role.SUPER_ADMIN:
        return True  # Super Admin has unrestricted permissions across all tenant features

    custom_perms = getattr(user, "_custom_permissions", None)
    if custom_perms is not None:
        return any(check_permission_in_list(custom_perms, key) for key in permission_keys)

    from app.services.institution import DEFAULT_LEGACY_ROLE_PERMISSIONS
    legacy_perms = DEFAULT_LEGACY_ROLE_PERMISSIONS.get(user.role, [])
    return any(check_permission_in_list(legacy_perms, key) for key in permission_keys)


def require_permission(*permission_keys: str) -> Callable[[User], Coroutine[Any, Any, User]]:
    """FastAPI dependency enforcing dynamic fine-grained permission inside a tenant."""
    async def _dep(
        user: User = Depends(get_current_user),
        tenant_id: int = Depends(get_tenant_id),
    ) -> User:
        if not user_has_permission(user, *permission_keys):
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                f"Missing required permission: {' or '.join(permission_keys)}",
            )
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

