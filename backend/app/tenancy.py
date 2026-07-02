from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import Depends, HTTPException, status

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
