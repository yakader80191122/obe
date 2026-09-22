from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import CQIAction, Course, CurriculumRevisionLog, Regulation, User
from app.schemas.curriculum import (
    CurriculumRevisionCreate,
    CurriculumRevisionOut,
    CurriculumRevisionUpdate,
    EscalateCQIToBoSIn,
)
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["curriculum"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY, Role.BOS)
_admin = require_roles(Role.IQAC, Role.HOD, Role.BOS)


async def _enrich_revision(session: AsyncSession, rev: CurriculumRevisionLog, tenant_id: int) -> CurriculumRevisionOut:
    course_code = None
    course_title = None
    if rev.course_id:
        course = (await session.execute(
            scoped(select(Course), Course, tenant_id).where(Course.id == rev.course_id)
        )).scalar_one_or_none()
        if course:
            course_code = course.code
            course_title = course.title

    cqi_target_code = None
    cqi_gap_observed = None
    cqi_gap_target = None
    if rev.cqi_action_id:
        cqi = (await session.execute(
            scoped(select(CQIAction), CQIAction, tenant_id).where(CQIAction.id == rev.cqi_action_id)
        )).scalar_one_or_none()
        if cqi:
            cqi_target_code = cqi.target_code
            cqi_gap_observed = cqi.observed_level
            cqi_gap_target = cqi.target_level

    return CurriculumRevisionOut(
        id=rev.id,
        regulation_id=rev.regulation_id,
        course_id=rev.course_id,
        course_code=course_code,
        course_title=course_title,
        cqi_action_id=rev.cqi_action_id,
        cqi_target_code=cqi_target_code,
        cqi_gap_observed=cqi_gap_observed,
        cqi_gap_target=cqi_gap_target,
        meeting_no=rev.meeting_no,
        meeting_date=rev.meeting_date,
        agenda_item=rev.agenda_item,
        revision_type=rev.revision_type,
        recommendation=rev.recommendation,
        action_taken=rev.action_taken,
        effective_term=rev.effective_term,
        status=rev.status,
        created_by=rev.created_by,
        created_at=rev.created_at,
    )


@router.get("/regulations/{regulation_id}/curriculum-revisions", response_model=list[CurriculumRevisionOut])
async def list_curriculum_revisions(
    regulation_id: int,
    course_id: int | None = None,
    status_filter: str | None = Query(default=None, alias="status"),
    term: str | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[CurriculumRevisionOut]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    stmt = (
        scoped(select(CurriculumRevisionLog), CurriculumRevisionLog, tenant_id)
        .where(CurriculumRevisionLog.regulation_id == regulation_id)
        .order_by(CurriculumRevisionLog.id.desc())
    )
    if course_id is not None:
        stmt = stmt.where(CurriculumRevisionLog.course_id == course_id)
    if status_filter is not None:
        stmt = stmt.where(CurriculumRevisionLog.status == status_filter)
    if term is not None:
        stmt = stmt.where(CurriculumRevisionLog.effective_term == term)

    logs = list((await session.execute(stmt)).scalars().all())
    return [await _enrich_revision(session, log, tenant_id) for log in logs]


@router.post("/regulations/{regulation_id}/curriculum-revisions", response_model=CurriculumRevisionOut, status_code=status.HTTP_201_CREATED)
async def create_curriculum_revision(
    regulation_id: int,
    body: CurriculumRevisionCreate,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> CurriculumRevisionOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    if body.course_id is not None:
        await require_owned(session, Course, body.course_id, tenant_id)
    if body.cqi_action_id is not None:
        await require_owned(session, CQIAction, body.cqi_action_id, tenant_id)

    rev = CurriculumRevisionLog(
        tenant_id=tenant_id,
        regulation_id=regulation_id,
        course_id=body.course_id,
        cqi_action_id=body.cqi_action_id,
        meeting_no=body.meeting_no,
        meeting_date=body.meeting_date,
        agenda_item=body.agenda_item,
        revision_type=body.revision_type,
        recommendation=body.recommendation,
        action_taken=body.action_taken,
        effective_term=body.effective_term,
        status=body.status,
        created_by=user.id,
    )
    session.add(rev)
    await session.commit()
    await session.refresh(rev)
    return await _enrich_revision(session, rev, tenant_id)


@router.post("/cqi/actions/{action_id}/escalate-bos", response_model=CurriculumRevisionOut, status_code=status.HTTP_201_CREATED)
async def escalate_cqi_to_bos(
    action_id: int,
    body: EscalateCQIToBoSIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> CurriculumRevisionOut:
    cqi = await require_owned(session, CQIAction, action_id, tenant_id)

    agenda = body.agenda_item or (
        f"BoS Curriculum Revision triggered by {cqi.target_code} attainment shortfall "
        f"({cqi.observed_level:.2f} < target {cqi.target_level:.2f})"
    )
    rec = body.recommendation or (
        f"Board recommendation addressing diagnosis: {cqi.diagnosis}"
    )
    act = body.action_taken or cqi.action

    rev = CurriculumRevisionLog(
        tenant_id=tenant_id,
        regulation_id=cqi.regulation_id,
        course_id=cqi.course_id,
        cqi_action_id=cqi.id,
        meeting_no=body.meeting_no,
        meeting_date=body.meeting_date,
        agenda_item=agenda,
        revision_type=body.revision_type,
        recommendation=rec,
        action_taken=act,
        effective_term=body.effective_term,
        status="PROPOSED",
        created_by=user.id,
    )
    session.add(rev)
    await session.commit()
    await session.refresh(rev)
    return await _enrich_revision(session, rev, tenant_id)


@router.get("/curriculum-revisions/{revision_id}", response_model=CurriculumRevisionOut)
async def get_curriculum_revision(
    revision_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> CurriculumRevisionOut:
    rev = await require_owned(session, CurriculumRevisionLog, revision_id, tenant_id)
    return await _enrich_revision(session, rev, tenant_id)


@router.patch("/curriculum-revisions/{revision_id}", response_model=CurriculumRevisionOut)
async def patch_curriculum_revision(
    revision_id: int,
    body: CurriculumRevisionUpdate,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> CurriculumRevisionOut:
    rev = await require_owned(session, CurriculumRevisionLog, revision_id, tenant_id)
    if body.meeting_no is not None:
        rev.meeting_no = body.meeting_no
    if body.meeting_date is not None:
        rev.meeting_date = body.meeting_date
    if body.agenda_item is not None:
        rev.agenda_item = body.agenda_item
    if body.revision_type is not None:
        rev.revision_type = body.revision_type
    if body.recommendation is not None:
        rev.recommendation = body.recommendation
    if body.action_taken is not None:
        rev.action_taken = body.action_taken
    if body.effective_term is not None:
        rev.effective_term = body.effective_term
    if body.status is not None:
        rev.status = body.status

    await session.commit()
    await session.refresh(rev)
    return await _enrich_revision(session, rev, tenant_id)


@router.delete("/curriculum-revisions/{revision_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_curriculum_revision(
    revision_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_admin),
) -> None:
    rev = await require_owned(session, CurriculumRevisionLog, revision_id, tenant_id)
    await session.delete(rev)
    await session.commit()
