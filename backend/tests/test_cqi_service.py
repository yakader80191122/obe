import pytest
from sqlalchemy import select

from app.agent.cqi import run_cqi
from app.agent.llm import CQIDraft
from app.enums import AssessmentKind, Bloom, CoursePart, CQIStatus, CQITargetKind
from app.models import Assessment, CO, COPOMap, CQIAction, Course, Mark, PO, Question, Student


class _FakeClient:
    def __init__(self):
        self.calls = 0

    async def complete_structured(self, system, user):
        self.calls += 1
        return CQIDraft(diagnosis="root cause", action="run a tutorial"), "mock"


async def _seed_below_target(session_factory, reg):
    """One course, CO1 below target (all students fail), a CO1->PO1 weight."""
    tid = reg["tenant"]
    async with session_factory() as s:
        course = Course(regulation_id=reg["regulation"], code="CSX", title="X", credits=4,
                        part=CoursePart.PART_III, semester=1, tenant_id=tid)
        s.add(course)
        await s.flush()
        co = CO(course_id=course.id, code="CO1", statement="x", bloom=Bloom.K3, tenant_id=tid)
        po = PO(regulation_id=reg["regulation"], code="PO1", statement="x", tenant_id=tid)
        s.add_all([co, po])
        await s.flush()
        s.add(COPOMap(co_id=co.id, po_id=po.id, weight=3, tenant_id=tid))
        a = Assessment(course_id=course.id, kind=AssessmentKind.END_SEM, name="ESE",
                       term="T", tenant_id=tid)
        s.add(a)
        await s.flush()
        q = Question(assessment_id=a.id, co_id=co.id, number="1", max_marks=10,
                     bloom=Bloom.K3, tenant_id=tid)
        s.add(q)
        await s.flush()
        studs = [Student(regulation_id=reg["regulation"], roll_no=f"R{i}", name=f"S{i}",
                         tenant_id=tid) for i in range(3)]
        s.add_all(studs)
        await s.flush()
        for st in studs:  # everyone scores 2/10 -> 0% clear -> L0 -> below target 2.0
            s.add(Mark(question_id=q.id, student_id=st.id, marks=2, tenant_id=tid))
        await s.commit()
        return {"course": course.id, "co": co.id, "po": po.id}


@pytest.mark.asyncio
async def test_run_cqi_drafts_action_for_below_target_co(session_factory, reg1):
    await _seed_below_target(session_factory, reg1)
    client = _FakeClient()
    async with session_factory() as s:
        actions = await run_cqi(s, reg1["tenant"], reg1["regulation"], "T", client)
    kinds = {(a.target_kind, a.target_code) for a in actions}
    assert CQITargetKind.CO in {k for k, _ in kinds}
    co_action = next(a for a in actions if a.target_code == "CO1")
    assert co_action.target_kind == CQITargetKind.CO
    assert co_action.status == CQIStatus.DRAFT
    assert co_action.diagnosis == "root cause" and co_action.action == "run a tutorial"
    assert co_action.provider == "mock" and co_action.observed_level == 0.0
    assert client.calls >= 1


@pytest.mark.asyncio
async def test_rerun_does_not_clobber_approved(session_factory, reg1):
    await _seed_below_target(session_factory, reg1)
    client = _FakeClient()
    async with session_factory() as s:
        first = await run_cqi(s, reg1["tenant"], reg1["regulation"], "T", client)
        co_action = next(a for a in first if a.target_code == "CO1")
        co_action.status = CQIStatus.APPROVED
        co_action.action = "APPROVED TEXT"
        await s.commit()
    async with session_factory() as s:
        await run_cqi(s, reg1["tenant"], reg1["regulation"], "T", client)
    async with session_factory() as s:
        rows = (await s.execute(select(CQIAction).where(CQIAction.target_code == "CO1"))).scalars().all()
    assert len(rows) == 1
    assert rows[0].status == CQIStatus.APPROVED and rows[0].action == "APPROVED TEXT"


@pytest.mark.asyncio
async def test_run_cqi_no_gaps_returns_empty(session_factory, reg1):
    # no courses/marks at all -> no gaps
    client = _FakeClient()
    async with session_factory() as s:
        actions = await run_cqi(s, reg1["tenant"], reg1["regulation"], "T", client)
    assert actions == []
    assert client.calls == 0
