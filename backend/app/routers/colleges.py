from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import College
from app.schemas.org import CollegeIn, CollegeOut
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
