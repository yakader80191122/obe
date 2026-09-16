from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import AttainmentConfig, AttainmentSnapshot, CO, Course, Regulation
from app.schemas.attainment import (
    AttainmentConfigIn, AttainmentConfigOut, COAttainmentOut, PEOAttainmentOut, POAttainmentOut,
    SnapshotCreateIn, SnapshotOut, YoYTrendOut, YoYTrendPoint,
)
from app.services.attainment import compute_course_co, compute_peo_attainment, compute_po, config_for_regulation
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


@router.get("/regulations/{regulation_id}/peo-attainment", response_model=PEOAttainmentOut)
async def peo_attainment(regulation_id: int,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         _: object = Depends(_staff)) -> PEOAttainmentOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    return await compute_peo_attainment(session, tenant_id, regulation_id)


@router.post("/regulations/{regulation_id}/snapshots", response_model=list[SnapshotOut])
async def create_snapshot(regulation_id: int, body: SnapshotCreateIn,
                          tenant_id: int = Depends(get_tenant_id),
                          session: AsyncSession = Depends(get_session),
                          _: object = Depends(_config_writer)) -> list[AttainmentSnapshot]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    cfg = await config_for_regulation(session, tenant_id, regulation_id)
    target_lvl = cfg.target_level if cfg else 2.0

    pos, psos = await compute_po(session, tenant_id, regulation_id)
    peo_res = await compute_peo_attainment(session, tenant_id, regulation_id)

    snapshots: list[AttainmentSnapshot] = []

    # PO Snapshot
    po_levels = [p.level for p in pos if p.level is not None]
    po_avg = sum(po_levels) / len(po_levels) if po_levels else 0.0
    po_snap = AttainmentSnapshot(
        tenant_id=tenant_id,
        regulation_id=regulation_id,
        academic_year=body.academic_year,
        entity_type="PO",
        target_level=target_lvl,
        attained_level=round(po_avg, 2),
        details={p.code: p.level for p in pos},
    )
    session.add(po_snap)
    snapshots.append(po_snap)

    # PSO Snapshot
    if psos:
        pso_levels = [p.level for p in psos if p.level is not None]
        pso_avg = sum(pso_levels) / len(pso_levels) if pso_levels else 0.0
        pso_snap = AttainmentSnapshot(
            tenant_id=tenant_id,
            regulation_id=regulation_id,
            academic_year=body.academic_year,
            entity_type="PSO",
            target_level=target_lvl,
            attained_level=round(pso_avg, 2),
            details={p.code: p.level for p in psos},
        )
        session.add(pso_snap)
        snapshots.append(pso_snap)

    # PEO Snapshot
    if peo_res.peos:
        peo_levels = [p.combined_level for p in peo_res.peos if p.combined_level is not None]
        peo_avg = sum(peo_levels) / len(peo_levels) if peo_levels else 0.0
        peo_snap = AttainmentSnapshot(
            tenant_id=tenant_id,
            regulation_id=regulation_id,
            academic_year=body.academic_year,
            entity_type="PEO",
            target_level=target_lvl,
            attained_level=round(peo_avg, 2),
            details={p.code: p.combined_level for p in peo_res.peos},
        )
        session.add(peo_snap)
        snapshots.append(peo_snap)

    await session.commit()
    for s in snapshots:
        await session.refresh(s)
    return snapshots


@router.get("/regulations/{regulation_id}/snapshots", response_model=list[SnapshotOut])
async def list_snapshots(regulation_id: int,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         _: object = Depends(_staff)) -> list[AttainmentSnapshot]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    stmt = (scoped(select(AttainmentSnapshot), AttainmentSnapshot, tenant_id)
            .where(AttainmentSnapshot.regulation_id == regulation_id)
            .order_by(AttainmentSnapshot.academic_year.asc(), AttainmentSnapshot.created_at.asc()))
    return list((await session.execute(stmt)).scalars().all())


@router.get("/regulations/{regulation_id}/trends", response_model=YoYTrendOut)
async def get_trends(regulation_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> YoYTrendOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    snapshots = await list_snapshots(regulation_id, tenant_id, session, None)
    trends: list[YoYTrendPoint] = []
    for s in snapshots:
        trends.append(YoYTrendPoint(
            academic_year=s.academic_year,
            target_level=s.target_level,
            attained_level=s.attained_level,
            entity_type=s.entity_type,
            entity_code=None,
        ))
    return YoYTrendOut(regulation_id=regulation_id, trends=trends)
