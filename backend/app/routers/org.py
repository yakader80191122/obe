from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Department, Program, Regulation
from app.schemas.org import (
    DepartmentIn, DepartmentOut,
    ProgramIn, ProgramOut,
    RegulationIn, RegulationOut,
)
from app.tenancy import get_tenant_id, require_roles, scoped

router = APIRouter(prefix="/org", tags=["org"])
_staff = require_roles(Role.IQAC, Role.HOD)


@router.post("/departments", response_model=DepartmentOut,
             status_code=status.HTTP_201_CREATED)
async def create_department(
    body: DepartmentIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Department:
    dept = Department(name=body.name, code=body.code, tenant_id=tenant_id)
    session.add(dept)
    await session.commit()
    await session.refresh(dept)
    return dept


@router.get("/departments", response_model=list[DepartmentOut])
async def list_departments(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[Department]:
    stmt = scoped(select(Department), Department, tenant_id).order_by(Department.id)
    result = await session.execute(stmt)
    return list(result.scalars().all())


@router.post("/programs", response_model=ProgramOut,
             status_code=status.HTTP_201_CREATED)
async def create_program(
    body: ProgramIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Program:
    dept = (await session.execute(
        scoped(select(Department), Department, tenant_id).where(Department.id == body.department_id)
    )).scalar_one_or_none()
    if dept is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Department not found")
    prog = Program(name=body.name, department_id=body.department_id, tenant_id=tenant_id)
    session.add(prog)
    await session.commit()
    await session.refresh(prog)
    return prog


@router.get("/programs", response_model=list[ProgramOut])
async def list_programs(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[Program]:
    stmt = scoped(select(Program), Program, tenant_id).order_by(Program.id)
    result = await session.execute(stmt)
    return list(result.scalars().all())


@router.post("/regulations", response_model=RegulationOut,
             status_code=status.HTTP_201_CREATED)
async def create_regulation(
    body: RegulationIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Regulation:
    prog = (await session.execute(
        scoped(select(Program), Program, tenant_id).where(Program.id == body.program_id)
    )).scalar_one_or_none()
    if prog is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Program not found")
    reg = Regulation(program_id=body.program_id, code=body.code, year=body.year,
                     tenant_id=tenant_id)
    session.add(reg)
    await session.commit()
    await session.refresh(reg)
    return reg


@router.get("/regulations", response_model=list[RegulationOut])
async def list_regulations(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[Regulation]:
    stmt = scoped(select(Regulation), Regulation, tenant_id).order_by(Regulation.id)
    result = await session.execute(stmt)
    return list(result.scalars().all())
