from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.engine import (
    AttainmentParams, COBreakdown, COContribution, COInput, COResult, DEFAULT_PARAMS,
    QuestionInput, co_attainment, co_breakdown, po_rollup,
)
from app.enums import AssessmentKind
from app.models import (
    Assessment, AttainmentConfig, COPOMap, COPSOMap, Course, Mark, PO, PSO, Question,
)
from app.schemas.attainment import POAttainmentRow
from app.tenancy import scoped


def params_from_config(cfg: AttainmentConfig | None) -> AttainmentParams:
    if cfg is None:
        return DEFAULT_PARAMS
    return AttainmentParams(
        target_pct=cfg.target_pct, l1_min=cfg.l1_min, l2_min=cfg.l2_min, l3_min=cfg.l3_min,
        method=cfg.method.value, internal_weight=cfg.internal_weight,
        external_weight=cfg.external_weight,
    )


async def config_for_regulation(
    session: AsyncSession, tenant_id: int, regulation_id: int
) -> AttainmentConfig | None:
    return (await session.execute(
        scoped(select(AttainmentConfig), AttainmentConfig, tenant_id)
        .where(AttainmentConfig.regulation_id == regulation_id)
    )).scalar_one_or_none()


async def _co_inputs_for_course(
    session: AsyncSession, tenant_id: int, course_id: int, term: str | None = None
) -> list[COInput]:
    stmt = (
        scoped(select(Question, Assessment.kind), Question, tenant_id)
        .join(Assessment, Assessment.id == Question.assessment_id)
        .where(Assessment.course_id == course_id)
    )
    if term:
        stmt = stmt.where(Assessment.term == term)
    rows = (await session.execute(stmt)).all()
    q_ids = [q.id for q, _ in rows]
    marks_by_q: dict[int, dict[int, float]] = defaultdict(dict)
    if q_ids:
        marks = (await session.execute(
            scoped(select(Mark), Mark, tenant_id).where(Mark.question_id.in_(q_ids))
        )).scalars().all()
        for m in marks:
            marks_by_q[m.question_id][m.student_id] = m.marks
    by_co: dict[int, list[QuestionInput]] = defaultdict(list)
    for q, kind in rows:
        by_co[q.co_id].append(QuestionInput(
            question_id=q.id, max_marks=q.max_marks,
            is_external=(kind == AssessmentKind.END_SEM),
            student_marks=dict(marks_by_q.get(q.id, {})),
            bloom=q.bloom.value,
        ))
    return [COInput(co_id=cid, questions=qs) for cid, qs in by_co.items()]


async def compute_course_co(
    session: AsyncSession, tenant_id: int, course: Course, term: str | None = None
) -> list[COResult]:
    cfg = await config_for_regulation(session, tenant_id, course.regulation_id)
    params = params_from_config(cfg)
    inputs = await _co_inputs_for_course(session, tenant_id, course.id, term)
    results = [co_attainment(ci, params) for ci in inputs]
    return sorted(results, key=lambda r: r.co_id)


async def co_breakdowns_for_course(
    session: AsyncSession, tenant_id: int, course: Course, term: str | None = None
) -> dict[int, COBreakdown]:
    cfg = await config_for_regulation(session, tenant_id, course.regulation_id)
    params = params_from_config(cfg)
    inputs = await _co_inputs_for_course(session, tenant_id, course.id, term)
    return {ci.co_id: co_breakdown(ci, params) for ci in inputs}


async def compute_po(
    session: AsyncSession, tenant_id: int, regulation_id: int
) -> tuple[list[POAttainmentRow], list[POAttainmentRow]]:
    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id)
        .where(Course.regulation_id == regulation_id)
    )).scalars().all()
    co_level: dict[int, float] = {}
    for course in courses:
        for res in await compute_course_co(session, tenant_id, course):
            if res.level is not None:
                co_level[res.co_id] = res.level
    co_ids = list(co_level)
    po_contribs: dict[int, list[COContribution]] = defaultdict(list)
    pso_contribs: dict[int, list[COContribution]] = defaultdict(list)
    if co_ids:
        for m in (await session.execute(scoped(select(COPOMap), COPOMap, tenant_id)
                                        .where(COPOMap.co_id.in_(co_ids)))).scalars():
            po_contribs[m.po_id].append(
                COContribution(co_id=m.co_id, level=co_level[m.co_id], weight=m.weight))
        for m in (await session.execute(scoped(select(COPSOMap), COPSOMap, tenant_id)
                                        .where(COPSOMap.co_id.in_(co_ids)))).scalars():
            pso_contribs[m.pso_id].append(
                COContribution(co_id=m.co_id, level=co_level[m.co_id], weight=m.weight))
    pos = (await session.execute(scoped(select(PO), PO, tenant_id)
                                 .where(PO.regulation_id == regulation_id).order_by(PO.id))).scalars().all()
    psos = (await session.execute(scoped(select(PSO), PSO, tenant_id)
                                  .where(PSO.regulation_id == regulation_id).order_by(PSO.id))).scalars().all()
    po_rows = [POAttainmentRow(id=p.id, code=p.code, level=po_rollup(po_contribs.get(p.id, []))) for p in pos]
    pso_rows = [POAttainmentRow(id=p.id, code=p.code, level=po_rollup(pso_contribs.get(p.id, []))) for p in psos]
    return po_rows, pso_rows
