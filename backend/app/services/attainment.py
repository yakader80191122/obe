from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.engine import (
    AttainmentParams, COBreakdown, COContribution, COInput, COResult, DEFAULT_PARAMS,
    QuestionInput, blend_direct_indirect, co_attainment, co_breakdown, compute_indirect_level, peo_rollup, po_rollup,
)
from app.enums import AssessmentKind, AttainmentMethod
from app.models import (
    PEO, Assessment, AttainmentConfig, COPOMap, COPSOMap, Course, Mark, PO, POPEOMap, PSO, Question, Survey,
    SurveyAnswer, SurveyQuestion, TenantInstitutionConfig,
)
from app.schemas.attainment import (
    AttainmentConfigIn, AttainmentConfigOut, PEOAttainmentOut, PEOAttainmentRow, POAttainmentRow,
)
from app.services.institution import get_or_create_institution_config
from app.tenancy import scoped


def params_from_config(cfg: AttainmentConfig | None) -> AttainmentParams:
    if cfg is None:
        return DEFAULT_PARAMS
    return AttainmentParams(
        target_pct=cfg.target_pct, l1_min=cfg.l1_min, l2_min=cfg.l2_min, l3_min=cfg.l3_min,
        method=cfg.method.value,
        direct_scale=getattr(cfg, "direct_scale", "discrete") or "discrete",
        internal_weight=cfg.internal_weight,
        external_weight=cfg.external_weight,
        po_formula=getattr(cfg, "po_formula", "weighted_avg") or "weighted_avg",
        indirect_method=getattr(cfg, "indirect_method", "band_mean") or "band_mean",
        indirect_likert_max=getattr(cfg, "indirect_likert_max", 5) or 5,
        indirect_min_rating=getattr(cfg, "indirect_min_rating", 4) or 4,
    )


async def get_regulation_override_config(
    session: AsyncSession, tenant_id: int, regulation_id: int
) -> AttainmentConfig | None:
    """Return only an explicit DB override row for this regulation, if configured."""
    return (await session.execute(
        scoped(select(AttainmentConfig), AttainmentConfig, tenant_id)
        .where(AttainmentConfig.regulation_id == regulation_id)
    )).scalar_one_or_none()


async def _get_college_default_payload(session: AsyncSession, tenant_id: int) -> dict | None:
    inst_cfg = (await session.execute(
        scoped(select(TenantInstitutionConfig), TenantInstitutionConfig, tenant_id)
    )).scalar_one_or_none()
    if inst_cfg is None or not isinstance(inst_cfg.portal_settings, dict):
        return None
    raw = inst_cfg.portal_settings.get("default_attainment_config")
    if not isinstance(raw, dict):
        return None
    return AttainmentConfigIn.model_validate(raw).model_dump()


async def get_college_default_config_out(session: AsyncSession, tenant_id: int) -> AttainmentConfigOut:
    """Return the campus-wide fallback formula config (or system default when unset)."""
    payload = await _get_college_default_payload(session, tenant_id)
    if payload is None:
        return AttainmentConfigOut(
            regulation_id=None, config_source="system_default", **AttainmentConfigIn().model_dump()
        )
    return AttainmentConfigOut(regulation_id=None, config_source="college_default", **payload)


async def set_college_default_config(
    session: AsyncSession, tenant_id: int, body: AttainmentConfigIn
) -> AttainmentConfigOut:
    """Persist the campus-wide default attainment formula inherited by uncustomized regulations."""
    inst_cfg = await get_or_create_institution_config(session, tenant_id)
    updated_settings = dict(inst_cfg.portal_settings) if isinstance(inst_cfg.portal_settings, dict) else {}
    updated_settings["default_attainment_config"] = body.model_dump(mode="json")
    inst_cfg.portal_settings = updated_settings
    flag_modified(inst_cfg, "portal_settings")
    await session.commit()
    return AttainmentConfigOut(regulation_id=None, config_source="college_default", **body.model_dump())


async def resolve_attainment_config_out(
    session: AsyncSession, tenant_id: int, regulation_id: int
) -> AttainmentConfigOut:
    """Resolve effective config for display/API with inheritance source metadata."""
    override = await get_regulation_override_config(session, tenant_id, regulation_id)
    if override is not None:
        return AttainmentConfigOut.model_validate(override).model_copy(
            update={"config_source": "regulation_override"}
        )
    default_payload = await _get_college_default_payload(session, tenant_id)
    if default_payload is not None:
        return AttainmentConfigOut(
            regulation_id=regulation_id, config_source="college_default", **default_payload
        )
    return AttainmentConfigOut(
        regulation_id=regulation_id, config_source="system_default", **AttainmentConfigIn().model_dump()
    )


async def config_for_regulation(
    session: AsyncSession, tenant_id: int, regulation_id: int
) -> AttainmentConfig | None:
    """Resolve effective config: explicit regulation override -> college default -> system default."""
    override = await get_regulation_override_config(session, tenant_id, regulation_id)
    if override is not None:
        return override
    default_payload = await _get_college_default_payload(session, tenant_id)
    if default_payload is None:
        return None
    default_payload["method"] = AttainmentMethod(default_payload["method"])
    # Return an uncommitted in-memory AttainmentConfig carrying the college default values.
    return AttainmentConfig(tenant_id=tenant_id, regulation_id=regulation_id, **default_payload)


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
    cfg = await config_for_regulation(session, tenant_id, regulation_id)
    params = params_from_config(cfg)
    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id)
        .where(Course.regulation_id == regulation_id)
    )).scalars().all()
    co_level: dict[int, float] = {}
    co_credits: dict[int, float] = {}
    for course in courses:
        for res in await compute_course_co(session, tenant_id, course):
            if res.level is not None:
                co_level[res.co_id] = res.level
                co_credits[res.co_id] = float(course.credits or 1.0)
    co_ids = list(co_level)
    po_contribs: dict[int, list[COContribution]] = defaultdict(list)
    pso_contribs: dict[int, list[COContribution]] = defaultdict(list)
    if co_ids:
        for m in (await session.execute(scoped(select(COPOMap), COPOMap, tenant_id)
                                        .where(COPOMap.co_id.in_(co_ids)))).scalars():
            po_contribs[m.po_id].append(
                COContribution(
                    co_id=m.co_id,
                    level=co_level[m.co_id],
                    weight=m.weight,
                    course_credits=co_credits.get(m.co_id, 1.0),
                ))
        for m in (await session.execute(scoped(select(COPSOMap), COPSOMap, tenant_id)
                                        .where(COPSOMap.co_id.in_(co_ids)))).scalars():
            pso_contribs[m.pso_id].append(
                COContribution(
                    co_id=m.co_id,
                    level=co_level[m.co_id],
                    weight=m.weight,
                    course_credits=co_credits.get(m.co_id, 1.0),
                ))
    pos = (await session.execute(scoped(select(PO), PO, tenant_id)
                                 .where(PO.regulation_id == regulation_id).order_by(PO.id))).scalars().all()
    psos = (await session.execute(scoped(select(PSO), PSO, tenant_id)
                                  .where(PSO.regulation_id == regulation_id).order_by(PSO.id))).scalars().all()
    po_rows = [POAttainmentRow(id=p.id, code=p.code, level=po_rollup(po_contribs.get(p.id, []), formula=params.po_formula)) for p in pos]
    pso_rows = [POAttainmentRow(id=p.id, code=p.code, level=po_rollup(pso_contribs.get(p.id, []), formula=params.po_formula)) for p in psos]
    return po_rows, pso_rows


async def compute_peo_attainment(
    session: AsyncSession, tenant_id: int, regulation_id: int
) -> PEOAttainmentOut:
    cfg = await config_for_regulation(session, tenant_id, regulation_id)
    params = params_from_config(cfg)
    direct_w = getattr(cfg, "po_direct_weight", 0.8) if cfg is not None else 0.8
    indirect_w = getattr(cfg, "po_indirect_weight", 0.2) if cfg is not None else 0.2

    po_rows, _ = await compute_po(session, tenant_id, regulation_id)
    po_map = {p.id: p.level for p in po_rows}

    peos = (await session.execute(
        scoped(select(PEO), PEO, tenant_id).where(PEO.regulation_id == regulation_id).order_by(PEO.id)
    )).scalars().all()

    maps = (await session.execute(
        scoped(select(POPEOMap), POPEOMap, tenant_id)
        .join(PEO, PEO.id == POPEOMap.peo_id)
        .where(PEO.regulation_id == regulation_id)
    )).scalars().all()

    peo_po_map: dict[int, list[int]] = defaultdict(list)
    for m in maps:
        peo_po_map[m.peo_id].append(m.po_id)

    surveys = (await session.execute(
        scoped(select(Survey), Survey, tenant_id).where(Survey.regulation_id == regulation_id)
    )).scalars().all()
    survey_ids = [s.id for s in surveys]

    rows: list[PEOAttainmentRow] = []
    for peo in peos:
        mapped_pos = peo_po_map.get(peo.id, [])
        po_levels = [po_map.get(pid) for pid in mapped_pos if po_map.get(pid) is not None]
        direct_level = peo_rollup(po_levels)

        scores = []
        if survey_ids:
            ans_stmt = (
                select(SurveyAnswer.score)
                .join(SurveyQuestion, SurveyAnswer.question_id == SurveyQuestion.id)
                .where(
                    SurveyQuestion.survey_id.in_(survey_ids),
                    SurveyQuestion.peo_id == peo.id,
                )
            )
            scores = list((await session.execute(ans_stmt)).scalars().all())

        if scores:
            indirect_level, _ = compute_indirect_level(scores, params)
            resp_cnt = len(scores)
        else:
            indirect_level = None
            resp_cnt = 0

        combined = blend_direct_indirect(direct_level, indirect_level, direct_w, indirect_w)

        rows.append(
            PEOAttainmentRow(
                peo_id=peo.id,
                code=peo.code,
                statement=peo.statement,
                direct_level=direct_level,
                indirect_level=indirect_level,
                combined_level=combined,
                response_count=resp_cnt,
            )
        )

    return PEOAttainmentOut(peos=rows, direct_weight=direct_w, indirect_weight=indirect_w)
