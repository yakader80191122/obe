from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import College, User
from app.schemas.org import CollegeIn, CollegeOut
from app.schemas.users import CollegeAdminIn, UserOut
from app.security import hash_password
from app.tenancy import require_roles

router = APIRouter(prefix="/colleges", tags=["colleges"])


@router.post("", response_model=CollegeOut, status_code=status.HTTP_201_CREATED)
async def create_college(
    body: CollegeIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> College:
    college = College(name=body.name, code=body.code)
    session.add(college)
    await session.commit()
    await session.refresh(college)
    return college


@router.get("", response_model=list[CollegeOut])
async def list_colleges(
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> list[College]:
    result = await session.execute(select(College).order_by(College.id))
    return list(result.scalars().all())


@router.post("/{college_id}/admin", response_model=UserOut,
             status_code=status.HTTP_201_CREATED)
async def create_college_admin(
    college_id: int, body: CollegeAdminIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> User:
    college = await session.get(College, college_id)
    if college is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")
    dup = (await session.execute(select(User).where(User.email == body.email))).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already exists")
    user = User(email=body.email, password_hash=hash_password(body.password),
                role=Role.IQAC, college_id=college_id)
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user
