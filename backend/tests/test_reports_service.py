import pytest

from app.agent.llm import CQIDraft
from app.enums import AssessmentKind, Bloom, CoursePart
from app.models import (
    Assessment, CO, COPOMap, Course, Mark, PO, PSO, Question, Student, College,
)
from app.services.reports import gather_report_data


class _FakeClient:
    async def complete_structured(self, system, user):
        return CQIDraft(diagnosis="weak K3", action="tutorial"), "mock"


async def _seed(session_factory, reg):
    """CO1 all-clear (Met), CO2 all-fail (Gap), a CO2->PO1 map, a PSO."""
    tid = reg["tenant"]
    async with session_factory() as s:
        # names for the Summary sheet
        s.add(College(id=tid, name="Alpha College", code="ALPHA")) if False else None
        course = Course(regulation_id=reg["regulation"], code="CS1", title="Prog",
                        credits=4, part=CoursePart.PART_III, semester=1, tenant_id=tid)
        s.add(course)
        await s.flush()
        co1 = CO(course_id=course.id, code="CO1", statement="x", bloom=Bloom.K3, tenant_id=tid)
        co2 = CO(course_id=course.id, code="CO2", statement="x", bloom=Bloom.K4, tenant_id=tid)
        po = PO(regulation_id=reg["regulation"], code="PO1", statement="x", tenant_id=tid)
        pso = PSO(regulation_id=reg["regulation"], code="PSO1", statement="x", tenant_id=tid)
        s.add_all([co1, co2, po, pso])
        await s.flush()
        s.add(COPOMap(co_id=co2.id, po_id=po.id, weight=3, tenant_id=tid))
        a = Assessment(course_id=course.id, kind=AssessmentKind.END_SEM, name="ESE",
                       term="T", tenant_id=tid)
        s.add(a)
        await s.flush()
        q1 = Question(assessment_id=a.id, co_id=co1.id, number="1", max_marks=10,
                      bloom=Bloom.K3, tenant_id=tid)
        q2 = Question(assessment_id=a.id, co_id=co2.id, number="2", max_marks=10,
                      bloom=Bloom.K4, tenant_id=tid)
        s.add_all([q1, q2])
        await s.flush()
        studs = [Student(regulation_id=reg["regulation"], roll_no=f"R{i}", name=f"S{i}",
                         tenant_id=tid) for i in range(3)]
        s.add_all(studs)
        await s.flush()
        for st in studs:
            s.add(Mark(question_id=q1.id, student_id=st.id, marks=9, tenant_id=tid))  # clear
            s.add(Mark(question_id=q2.id, student_id=st.id, marks=2, tenant_id=tid))  # fail
        await s.commit()


@pytest.mark.asyncio
async def test_gather_report_data(session_factory, reg1):
    await _seed(session_factory, reg1)
    async with session_factory() as s:
        data = await gather_report_data(s, reg1["tenant"], reg1["regulation"], "2026-07-05")
    assert data.regulation_code == "RCS2024" and data.generated_on == "2026-07-05"
    co_codes = {(r.co_code, r.status) for r in data.co_rows}
    assert ("CO1", "Met") in co_codes and ("CO2", "Gap") in co_codes
    gap_codes = {r.code for r in data.gap_rows}
    assert "CO2" in gap_codes and "PO1" in gap_codes   # PO1 rolls up only CO2 (level 0) -> gap
    assert all(r.shortfall is None or r.shortfall >= 0 for r in data.gap_rows)


@pytest.mark.asyncio
async def test_gather_includes_cqi_register(session_factory, reg1):
    from app.agent.cqi import run_cqi
    await _seed(session_factory, reg1)
    async with session_factory() as s:
        await run_cqi(s, reg1["tenant"], reg1["regulation"], "T", _FakeClient())
    async with session_factory() as s:
        data = await gather_report_data(s, reg1["tenant"], reg1["regulation"], "2026-07-05")
    assert any(r.target_code == "CO2" and r.action == "tutorial" for r in data.cqi_rows)
