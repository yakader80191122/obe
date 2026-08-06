from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_session
from app.enums import Role
from app.models.assessment import Rubric, RubricCriterion
from app.schemas.assessment import RubricIn, RubricOut
from app.tenancy import get_tenant_id, require_roles, scoped

router = APIRouter(prefix="/rubrics", tags=["rubrics"])
_staff = require_roles(Role.IQAC, Role.HOD)


@router.get("", response_model=list[RubricOut])
async def list_rubrics(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    stmt = (
        scoped(select(Rubric), Rubric, tenant_id)
        .options(selectinload(Rubric.criteria))
        .order_by(Rubric.id.desc())
    )
    res = await session.execute(stmt)
    return res.scalars().all()


@router.post("", response_model=RubricOut, status_code=201)
async def create_rubric(
    body: RubricIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    # Check if duplicate name exists
    dup_stmt = scoped(select(Rubric), Rubric, tenant_id).where(Rubric.name == body.name)
    dup = (await session.execute(dup_stmt)).scalar()
    if dup:
        raise HTTPException(status_code=409, detail=f"Rubric template with name '{body.name}' already exists.")

    rubric = Rubric(
        name=body.name,
        description=body.description,
        tenant_id=tenant_id
    )
    session.add(rubric)
    await session.flush()

    # Add criteria
    for c in body.criteria:
        crit = RubricCriterion(
            rubric_id=rubric.id,
            co_id=c.co_id,
            name=c.name,
            description=c.description,
            max_marks=c.max_marks,
            bloom=c.bloom,
            tenant_id=tenant_id
        )
        session.add(crit)
    
    await session.commit()
    
    # Reload with criteria loaded
    stmt = select(Rubric).where(Rubric.id == rubric.id).options(selectinload(Rubric.criteria))
    res = await session.execute(stmt)
    return res.scalar()


@router.delete("/{rubric_id}", status_code=204)
async def delete_rubric(
    rubric_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    stmt = scoped(select(Rubric), Rubric, tenant_id).where(Rubric.id == rubric_id)
    rubric = (await session.execute(stmt)).scalar()
    if not rubric:
        raise HTTPException(status_code=404, detail="Rubric not found")
    
    await session.delete(rubric)
    await session.commit()
