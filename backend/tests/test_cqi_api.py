import pytest_asyncio
import pytest
from httpx import ASGITransport, AsyncClient

from app.agent.llm import CQIDraft, NoProviderAvailable, get_llm_client
from app.enums import AssessmentKind, Bloom, CoursePart, Role
from app.models import (Assessment, CO, COPOMap, Course, Mark, PO, Question, Student, User)
from app.security import hash_password
from tests.conftest import login


class _FakeClient:
    async def complete_structured(self, system, user):
        return CQIDraft(diagnosis="d", action="a"), "mock"


class _DownClient:
    async def complete_structured(self, system, user):
        raise NoProviderAvailable("no key")


@pytest_asyncio.fixture
async def cqi_client(app_with_db):
    app_with_db.dependency_overrides[get_llm_client] = lambda: _FakeClient()
    transport = ASGITransport(app=app_with_db)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


async def _seed_gap(session_factory, reg):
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
        st = Student(regulation_id=reg["regulation"], roll_no="R1", name="S1", tenant_id=tid)
        s.add(st)
        await s.flush()
        s.add(Mark(question_id=q.id, student_id=st.id, marks=2, tenant_id=tid))
        await s.commit()


@pytest.mark.asyncio
async def test_run_lists_and_approves(cqi_client, reg1, session_factory):
    await _seed_gap(session_factory, reg1)
    await login(cqi_client, "iqac@alpha.edu")
    reg = reg1["regulation"]
    r = await cqi_client.post(f"/regulations/{reg}/cqi/run", json={"term": "T"})
    assert r.status_code == 200, r.text
    drafts = r.json()
    co_draft = next(d for d in drafts if d["target_code"] == "CO1")
    assert co_draft["status"] == "draft" and co_draft["provider"] == "mock"
    # list
    lst = await cqi_client.get(f"/regulations/{reg}/cqi/actions?term=T")
    assert lst.status_code == 200 and len(lst.json()) >= 1
    # approve
    p = await cqi_client.patch(f"/cqi/actions/{co_draft['id']}",
                               json={"action": "edited", "status": "approved"})
    assert p.status_code == 200
    assert p.json()["status"] == "approved" and p.json()["action"] == "edited"
    assert p.json()["approved_by"] is not None


@pytest.mark.asyncio
async def test_patch_rejects_effective_status(cqi_client, reg1, session_factory):
    await _seed_gap(session_factory, reg1)
    await login(cqi_client, "iqac@alpha.edu")
    reg = reg1["regulation"]
    d = (await cqi_client.post(f"/regulations/{reg}/cqi/run", json={"term": "T"})).json()[0]
    p = await cqi_client.patch(f"/cqi/actions/{d['id']}", json={"status": "effective"})
    assert p.status_code == 422


@pytest.mark.asyncio
async def test_run_cross_tenant_404(cqi_client, reg1, session_factory, seed):
    await _seed_gap(session_factory, reg1)
    await login(cqi_client, "iqac@beta.edu")  # tenant 2
    r = await cqi_client.post(f"/regulations/{reg1['regulation']}/cqi/run", json={"term": "T"})
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_patch_cross_tenant_404(cqi_client, reg1, session_factory, seed):
    await _seed_gap(session_factory, reg1)
    await login(cqi_client, "iqac@alpha.edu")
    reg = reg1["regulation"]
    d = (await cqi_client.post(f"/regulations/{reg}/cqi/run", json={"term": "T"})).json()[0]
    await login(cqi_client, "iqac@beta.edu")  # tenant 2, same client (session cookie swapped)
    p = await cqi_client.patch(f"/cqi/actions/{d['id']}", json={"status": "approved"})
    assert p.status_code == 404


@pytest.mark.asyncio
async def test_faculty_cannot_run_but_can_read(cqi_client, reg1, session_factory, seed):
    await _seed_gap(session_factory, reg1)
    async with session_factory() as s:
        s.add(User(email="fac@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"]))
        await s.commit()
    await login(cqi_client, "fac@alpha.edu")
    reg = reg1["regulation"]
    assert (await cqi_client.post(f"/regulations/{reg}/cqi/run", json={"term": "T"})).status_code == 403
    assert (await cqi_client.get(f"/regulations/{reg}/cqi/actions")).status_code == 200


@pytest.mark.asyncio
async def test_run_503_when_no_provider(app_with_db, reg1, session_factory):
    await _seed_gap(session_factory, reg1)
    app_with_db.dependency_overrides[get_llm_client] = lambda: _DownClient()
    transport = ASGITransport(app=app_with_db)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        await login(c, "iqac@alpha.edu")
        r = await c.post(f"/regulations/{reg1['regulation']}/cqi/run", json={"term": "T"})
    assert r.status_code == 503
