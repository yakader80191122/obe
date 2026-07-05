from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CO, CQIAction, College, Course, Program, Regulation
from app.reports import CORow, CQIRow, GapRow, OutcomeRow, ReportData
from app.services.attainment import compute_course_co, compute_po, config_for_regulation
from app.tenancy import scoped

_DEFAULT_TARGET_LEVEL = 2.0


def _status(level: float | None, target: float) -> str:
    if level is None:
        return "No data"
    return "Met" if level >= target else "Gap"


async def gather_report_data(
    session: AsyncSession, tenant_id: int, regulation_id: int, generated_on: str
) -> ReportData:
    reg = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id)
        .where(Regulation.id == regulation_id))).scalar_one()
    prog = (await session.execute(
        scoped(select(Program), Program, tenant_id)
        .where(Program.id == reg.program_id))).scalar_one_or_none()
    college = (await session.execute(
        select(College).where(College.id == tenant_id))).scalar_one_or_none()
    cfg = await config_for_regulation(session, tenant_id, regulation_id)
    target = cfg.target_level if cfg is not None else _DEFAULT_TARGET_LEVEL

    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id)
        .where(Course.regulation_id == regulation_id))).scalars().all()
    co_rows: list[CORow] = []
    gap_rows: list[GapRow] = []
    for course in courses:
        codes = dict((await session.execute(
            scoped(select(CO.id, CO.code), CO, tenant_id)
            .where(CO.course_id == course.id))).all())
        for r in await compute_course_co(session, tenant_id, course):
            code = codes.get(r.co_id, "")
            level = r.level
            status = _status(level, target)
            co_rows.append(CORow(course.code, code, r.internal_level, r.external_level,
                                 level, target, status))
            if status == "Gap" and level is not None:
                gap_rows.append(GapRow("CO", code, level, target, round(target - level, 2)))

    po_out, pso_out = await compute_po(session, tenant_id, regulation_id)
    po_rows = [OutcomeRow(p.code, p.level, target, _status(p.level, target)) for p in po_out]
    pso_rows = [OutcomeRow(p.code, p.level, target, _status(p.level, target)) for p in pso_out]
    for kind, rows in (("PO", po_out), ("PSO", pso_out)):
        for p in rows:
            if p.level is not None and p.level < target:
                gap_rows.append(GapRow(kind, p.code, p.level, target, round(target - p.level, 2)))

    actions = (await session.execute(
        scoped(select(CQIAction), CQIAction, tenant_id)
        .where(CQIAction.regulation_id == regulation_id).order_by(CQIAction.id))).scalars().all()
    cqi_rows = [CQIRow(a.target_code, a.term, a.observed_level, a.target_level,
                       a.diagnosis, a.action, a.status.value, a.provider) for a in actions]

    return ReportData(
        college_name=college.name if college else "",
        program_name=prog.name if prog else "",
        regulation_code=reg.code, regulation_year=reg.year, generated_on=generated_on,
        co_rows=co_rows, po_rows=po_rows, pso_rows=pso_rows, gap_rows=gap_rows,
        cqi_rows=cqi_rows,
    )
