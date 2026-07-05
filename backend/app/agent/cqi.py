"""CQI agent service — engine finds gaps, LLM only drafts prose.

The pure engine (app.engine) and the Plan 4 attainment service compute
below-target COs/POs/PSOs and their evidence. This module wires them to the
LLM client (app.agent.llm) to produce CQIAction drafts, upserting without
ever clobbering a human decision (APPROVED/REJECTED rows are left alone).
"""
import json
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.llm import LLMClient
from app.enums import CQIStatus, CQITargetKind
from app.engine import COBreakdown
from app.models import CO, Course, CQIAction
from app.services.attainment import (
    co_breakdowns_for_course, compute_course_co, compute_po, config_for_regulation,
)
from app.tenancy import scoped

_DEFAULT_TARGET_LEVEL = 2.0
_SYSTEM = (
    "You are an OBE (Outcome-Based Education) quality analyst for an Indian autonomous "
    "arts & science college preparing NAAC accreditation evidence. Given a below-target "
    "course or program outcome and its evidence, propose ONE concrete, defensible "
    "corrective action in NAAC/NBA continuous-improvement language. Respond ONLY as a "
    'JSON object with keys "diagnosis" (a concise root-cause hypothesis grounded in the '
    'evidence) and "action" (one specific intervention, e.g. a tutorial, remedial '
    "session, or assessment redesign)."
)


@dataclass
class Gap:
    target_kind: str            # "co" | "po" | "pso"
    target_id: int
    target_code: str
    observed_level: float
    target_level: float
    course_id: int | None = None
    evidence: dict = field(default_factory=dict)


def _co_evidence(bd: COBreakdown | None) -> dict:
    if bd is None:
        return {"questions": [], "by_bloom": {}}
    return {
        "questions": [{"question_id": q.question_id, "bloom": q.bloom,
                       "is_external": q.is_external, "clearing_pct": round(q.clearing_pct, 1)}
                      for q in bd.questions],
        "by_bloom": {b: round(v, 1) for b, v in bd.by_bloom.items()},
    }


async def find_gaps(session: AsyncSession, tenant_id: int, regulation_id: int) -> list[Gap]:
    cfg = await config_for_regulation(session, tenant_id, regulation_id)
    target = cfg.target_level if cfg is not None else _DEFAULT_TARGET_LEVEL
    gaps: list[Gap] = []
    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id).where(Course.regulation_id == regulation_id)
    )).scalars().all()
    for course in courses:
        results = await compute_course_co(session, tenant_id, course)
        codes = dict((await session.execute(
            scoped(select(CO.id, CO.code), CO, tenant_id).where(CO.course_id == course.id)
        )).all())
        breakdowns = await co_breakdowns_for_course(session, tenant_id, course)
        for r in results:
            if r.level is not None and r.level < target:
                gaps.append(Gap(target_kind="co", target_id=r.co_id,
                                target_code=codes.get(r.co_id, ""), course_id=course.id,
                                observed_level=r.level, target_level=target,
                                evidence=_co_evidence(breakdowns.get(r.co_id))))
    weak_cos = [{"code": g.target_code, "level": round(g.observed_level, 2)} for g in gaps]
    pos, psos = await compute_po(session, tenant_id, regulation_id)
    for kind, rows in (("po", pos), ("pso", psos)):
        for row in rows:
            if row.level is not None and row.level < target:
                gaps.append(Gap(target_kind=kind, target_id=row.id, target_code=row.code,
                                observed_level=row.level, target_level=target,
                                evidence={"weak_contributing_cos": weak_cos}))
    return gaps


def _build_prompt(gap: Gap) -> tuple[str, str]:
    user = json.dumps({
        "outcome": gap.target_code, "kind": gap.target_kind,
        "observed_level": round(gap.observed_level, 2), "target_level": gap.target_level,
        "evidence": gap.evidence,
    }, ensure_ascii=False)
    return _SYSTEM, user


async def run_cqi(session: AsyncSession, tenant_id: int, regulation_id: int, term: str,
                  client: LLMClient) -> list[CQIAction]:
    gaps = await find_gaps(session, tenant_id, regulation_id)
    existing = {
        (a.target_kind, a.target_id): a
        for a in (await session.execute(
            scoped(select(CQIAction), CQIAction, tenant_id)
            .where(CQIAction.regulation_id == regulation_id, CQIAction.term == term)
        )).scalars()
    }
    results: list[CQIAction] = []
    for gap in gaps:
        cur = existing.get((CQITargetKind(gap.target_kind), gap.target_id))
        if cur is not None and cur.status in (CQIStatus.APPROVED, CQIStatus.REJECTED):
            continue
        system, user = _build_prompt(gap)
        draft, provider = await client.complete_structured(system, user)
        if cur is None:
            cur = CQIAction(
                tenant_id=tenant_id, regulation_id=regulation_id, term=term,
                target_kind=CQITargetKind(gap.target_kind), target_id=gap.target_id,
                target_code=gap.target_code, course_id=gap.course_id,
                observed_level=gap.observed_level, target_level=gap.target_level,
                diagnosis=draft.diagnosis, action=draft.action,
                status=CQIStatus.DRAFT, provider=provider,
            )
            session.add(cur)
        else:
            cur.diagnosis, cur.action = draft.diagnosis, draft.action
            cur.observed_level, cur.target_level = gap.observed_level, gap.target_level
            cur.provider, cur.status = provider, CQIStatus.DRAFT
        results.append(cur)
    await session.commit()
    for a in results:
        await session.refresh(a)
    return results
