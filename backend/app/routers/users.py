from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import User
from app.schemas.users import UserCreateIn, UserOut, UserPatchIn
from app.security import hash_password
from app.tenancy import get_tenant_id, require_roles

router = APIRouter(prefix="/users", tags=["users"])
_managers = require_roles(Role.IQAC, Role.HOD)

_CAN_CREATE: dict[Role, set[Role]] = {
    Role.IQAC: {Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY},
    Role.HOD: {Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY},
    Role.SUPER_ADMIN: {Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY},
}


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: UserCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    creator: User = Depends(_managers),
) -> User:
    if body.role not in _CAN_CREATE.get(creator.role, set()):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            f"{creator.role.value} cannot create {body.role.value}",
        )
    dup = (await session.execute(select(User).where(User.email == body.email))).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already exists")
    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        role=body.role,
        college_id=tenant_id,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


@router.get("", response_model=list[UserOut])
async def list_users(
    page: int = 1,
    limit: int = 50,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_managers),
) -> list[User]:
    offset = (page - 1) * limit
    stmt = (
        select(User)
        .where(User.college_id == tenant_id)
        .order_by(User.id)
        .offset(offset)
        .limit(limit)
    )
    return list((await session.execute(stmt)).scalars().all())


@router.patch("/{user_id}", response_model=UserOut)
async def patch_user(
    user_id: int,
    body: UserPatchIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    manager: User = Depends(require_roles(Role.IQAC)),
) -> User:
    user = (
        await session.execute(
            select(User).where(User.id == user_id, User.college_id == tenant_id)
        )
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if body.is_active is False and user.id == manager.id:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Cannot deactivate yourself",
        )
    if body.is_active is not None:
        user.is_active = body.is_active
    if body.password is not None:
        user.password_hash = hash_password(body.password)
    if body.role is not None:
        user.role = body.role

    await session.commit()
    await session.refresh(user)
    return user
