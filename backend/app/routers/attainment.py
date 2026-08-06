from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import AttainmentConfig, CO, Course, Regulation
from app.schemas.attainment import (
    AttainmentConfigIn, AttainmentConfigOut, COAttainmentOut, POAttainmentOut,
)
from app.services.attainment import compute_course_co, compute_po, config_for_regulation
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["attainment"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)
_config_writer = require_roles(Role.IQAC)


@router.get("/regulations/{regulation_id}/attainment-config", response_model=AttainmentConfigOut)
async def get_config(regulation_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> AttainmentConfigOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    cfg = await config_for_regulation(session, tenant_id, regulation_id)
    if cfg is None:
        return AttainmentConfigOut(regulation_id=regulation_id, **AttainmentConfigIn().model_dump())
    return AttainmentConfigOut.model_validate(cfg)


@router.put("/regulations/{regulation_id}/attainment-config", response_model=AttainmentConfigOut)
async def put_config(regulation_id: int, body: AttainmentConfigIn,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_config_writer)) -> AttainmentConfigOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    cfg = await config_for_regulation(session, tenant_id, regulation_id)
    if cfg is None:
        cfg = AttainmentConfig(regulation_id=regulation_id, tenant_id=tenant_id, **body.model_dump())
        session.add(cfg)
    else:
        for key, val in body.model_dump().items():
            setattr(cfg, key, val)
    await session.commit()
    await session.refresh(cfg)
    return AttainmentConfigOut.model_validate(cfg)


@router.get("/courses/{course_id}/attainment", response_model=list[COAttainmentOut])
async def course_attainment(course_id: int,
                            term: str | None = None,
                            tenant_id: int = Depends(get_tenant_id),
                            session: AsyncSession = Depends(get_session),
                            _: object = Depends(_staff)) -> list[COAttainmentOut]:
    course = await require_owned(session, Course, course_id, tenant_id)
    codes = dict((await session.execute(
        scoped(select(CO.id, CO.code), CO, tenant_id).where(CO.course_id == course_id)
    )).all())
    results = await compute_course_co(session, tenant_id, course, term)
    return [COAttainmentOut(code=codes.get(r.co_id, ""), **{
        k: getattr(r, k) for k in (
            "co_id", "level", "internal_level", "external_level",
            "internal_pct", "external_pct", "students_internal", "students_external")
    }) for r in results]


@router.get("/regulations/{regulation_id}/attainment/po", response_model=POAttainmentOut)
async def po_attainment(regulation_id: int,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> POAttainmentOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    pos, psos = await compute_po(session, tenant_id, regulation_id)
    return POAttainmentOut(pos=pos, psos=psos)
