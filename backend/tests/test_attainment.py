import pytest

from app.enums import AssessmentKind, Bloom, CoursePart
from app.models import (
    Assessment, CO, COPOMap, Course, Mark, PO, Question, Student,
)
from tests.conftest import login


async def _seed_scenario(session_factory, reg_ids):
    """One course, one CO, an internal + an end-sem assessment, 3 students,
    a CO->PO weight. Returns ids."""
    tid = reg_ids["tenant"]
    async with session_factory() as s:
        course = Course(regulation_id=reg_ids["regulation"], code="CSX", title="X",
                        credits=4, part=CoursePart.PART_III, semester=1, tenant_id=tid)
        s.add(course)
        await s.flush()
        co = CO(course_id=course.id, code="CO1", statement="x", bloom=Bloom.K3, tenant_id=tid)
        po = PO(regulation_id=reg_ids["regulation"], code="PO1", statement="x", tenant_id=tid)
        s.add_all([co, po])
        await s.flush()
        s.add(COPOMap(co_id=co.id, po_id=po.id, weight=3, tenant_id=tid))
        internal = Assessment(course_id=course.id, kind=AssessmentKind.INTERNAL_TEST,
                              name="CT1", term="T", tenant_id=tid)
        endsem = Assessment(course_id=course.id, kind=AssessmentKind.END_SEM,
                            name="ESE", term="T", tenant_id=tid)
        s.add_all([internal, endsem])
        await s.flush()
        qi = Question(assessment_id=internal.id, co_id=co.id, number="1",
                      max_marks=10, bloom=Bloom.K3, tenant_id=tid)
        qe = Question(assessment_id=endsem.id, co_id=co.id, number="1",
                      max_marks=10, bloom=Bloom.K3, tenant_id=tid)
        s.add_all([qi, qe])
        await s.flush()
        studs = [Student(regulation_id=reg_ids["regulation"], roll_no=f"R{i}", name=f"S{i}",
                         tenant_id=tid) for i in range(1, 4)]
        s.add_all(studs)
        await s.flush()
        # internal: 8,6,3 -> %80,60,30 -> 2/3 clear=66.7 -> L2
        # end-sem:  9,7,5 -> %90,70,50 -> 2/3 clear=66.7 -> L2  ; blend = 2.0
        for stud, mi, me in zip(studs, [8, 6, 3], [9, 7, 5]):
            s.add(Mark(question_id=qi.id, student_id=stud.id, marks=mi, tenant_id=tid))
            s.add(Mark(question_id=qe.id, student_id=stud.id, marks=me, tenant_id=tid))
        await s.commit()
        return {"course": course.id, "co": co.id, "po": po.id}


@pytest.mark.asyncio
async def test_course_co_attainment_endpoint(client, reg1, session_factory):
    ids = await _seed_scenario(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    r = await client.get(f"/courses/{ids['course']}/attainment")
    assert r.status_code == 200, r.text
    rows = r.json()
    assert len(rows) == 1
    row = rows[0]
    assert row["co_id"] == ids["co"] and row["code"] == "CO1"
    assert row["internal_level"] == 2.0 and row["external_level"] == 2.0
    assert row["level"] == 2.0
    assert row["students_internal"] == 3 and row["students_external"] == 3


@pytest.mark.asyncio
async def test_po_rollup_endpoint(client, reg1, session_factory):
    ids = await _seed_scenario(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    r = await client.get(f"/regulations/{reg1['regulation']}/attainment/po")
    assert r.status_code == 200, r.text
    body = r.json()
    po_row = next(p for p in body["pos"] if p["id"] == ids["po"])
    assert po_row["code"] == "PO1"
    assert po_row["level"] == 2.0  # single CO level 2.0, weight 3 -> 2.0


@pytest.mark.asyncio
async def test_config_changes_attainment(client, reg1, session_factory):
    ids = await _seed_scenario(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    # raise the target so fewer students clear -> lower level
    await client.put(f"/regulations/{reg1['regulation']}/attainment-config",
                     json={"target_pct": 85})
    r = await client.get(f"/courses/{ids['course']}/attainment")
    row = r.json()[0]
    # internal: only 90/... none >=85 except the 80? 80<85 -> 0 clear -> L0 both groups
    assert row["level"] == 0.0


@pytest.mark.asyncio
async def test_attainment_cross_tenant_404(client, reg1, session_factory, seed):
    ids = await _seed_scenario(session_factory, reg1)
    await login(client, "iqac@beta.edu")  # tenant 2
    assert (await client.get(f"/courses/{ids['course']}/attainment")).status_code == 404
    assert (await client.get(
        f"/regulations/{reg1['regulation']}/attainment/po")).status_code == 404
