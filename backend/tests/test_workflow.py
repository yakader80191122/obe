import pytest
import pytest_asyncio
from fastapi import status
from httpx import AsyncClient

from app.enums import Role
from app.models import College, Course, Department, Program, Regulation, User
from app.security import hash_password, sign_session


@pytest_asyncio.fixture
async def workflow_fixture(session_factory):
    """Creates college, reg, course, and users for each role."""
    async with session_factory() as s:
        college = College(name="Wf College", code="WFCOL")
        s.add(college)
        await s.flush()

        dept = Department(name="CS", code="CS", tenant_id=college.id)
        s.add(dept)
        await s.flush()
        prog = Program(name="B.Sc CS", department_id=dept.id, tenant_id=college.id)
        s.add(prog)
        await s.flush()
        reg = Regulation(program_id=prog.id, code="R2026", year=2026, tenant_id=college.id)
        s.add(reg)
        await s.flush()

        course = Course(
            regulation_id=reg.id,
            code="CS501",
            title="Software Governance",
            credits=4,
            part="part_iii",
            semester=5,
            tenant_id=college.id,
        )
        s.add(course)
        await s.flush()

        def _create_user(email: str, role: Role):
            return User(
                email=email,
                password_hash=hash_password("pw123456"),
                role=role,
                college_id=college.id,
            )

        fac = _create_user("fac_wf@demo.edu", Role.FACULTY)
        mc = _create_user("mc_wf@demo.edu", Role.MODULE_COORDINATOR)
        hod = _create_user("hod_wf@demo.edu", Role.HOD)
        bos = _create_user("bos_wf@demo.edu", Role.BOS)
        iqac = _create_user("iqac_wf@demo.edu", Role.IQAC)

        s.add_all([fac, mc, hod, bos, iqac])
        await s.commit()

        return {
            "college": college,
            "course": course,
            "fac": fac,
            "mc": mc,
            "hod": hod,
            "bos": bos,
            "iqac": iqac,
        }


@pytest.mark.asyncio
async def test_workflow_5_tier_happy_path(client: AsyncClient, workflow_fixture):
    fx = workflow_fixture
    course = fx["course"]
    fac = fx["fac"]
    mc = fx["mc"]
    hod = fx["hod"]
    bos = fx["bos"]

    # 1. GET initial workflow -> DRAFT
    client.cookies.set("obe_session", sign_session(fac.id))
    res = await client.get(f"/workflows/entity/course/{course.id}")
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["current_state"] == "draft"
    assert len(data["audit_logs"]) == 0

    # 2. Tier 1 -> Tier 2: Faculty submits (DRAFT -> SUBMITTED)
    res = await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "submit", "comments": "Initial curriculum draft submitted"},
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["current_state"] == "submitted"
    assert len(data["audit_logs"]) == 1
    assert data["audit_logs"][0]["action"] == "submit"

    # 3. Tier 2 -> Tier 3: MC approves (SUBMITTED -> MODULE_COORDINATOR)
    client.cookies.set("obe_session", sign_session(mc.id))
    res = await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "approve_mc", "comments": "Module syllabus reviewed & aligned"},
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["current_state"] == "module_coordinator"

    # 4. Tier 3 -> Tier 4: HOD approves (MODULE_COORDINATOR -> HOD_APPROVED)
    client.cookies.set("obe_session", sign_session(hod.id))
    res = await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "approve_hod", "comments": "Approved by Head of Dept"},
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["current_state"] == "hod_approved"

    # 5. Tier 4 -> Tier 5: BoS approves (HOD_APPROVED -> BOS_APPROVED)
    client.cookies.set("obe_session", sign_session(bos.id))
    res = await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "approve_bos", "comments": "Final approval by Board of Studies"},
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["current_state"] == "bos_approved"
    assert len(data["audit_logs"]) == 4


@pytest.mark.asyncio
async def test_workflow_unauthorized_role_rejection(client: AsyncClient, workflow_fixture):
    fx = workflow_fixture
    course = fx["course"]
    fac = fx["fac"]

    # Faculty submits
    client.cookies.set("obe_session", sign_session(fac.id))
    res = await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "submit", "comments": "Faculty submitting"},
    )
    assert res.status_code == status.HTTP_200_OK

    # Faculty trying to do MC approval -> 403 Forbidden
    res = await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "approve_mc", "comments": "Faculty self approving as MC"},
    )
    assert res.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.asyncio
async def test_workflow_rejection_and_comments_validation(client: AsyncClient, workflow_fixture):
    fx = workflow_fixture
    course = fx["course"]
    fac = fx["fac"]
    mc = fx["mc"]

    # Submit
    client.cookies.set("obe_session", sign_session(fac.id))
    await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "submit", "comments": "Ready for review"},
    )

    # MC rejects without comments -> 422 Unprocessable
    client.cookies.set("obe_session", sign_session(mc.id))
    res = await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "reject", "comments": ""},
    )
    assert res.status_code in (status.HTTP_422_UNPROCESSABLE_ENTITY, status.HTTP_422_UNPROCESSABLE_CONTENT)

    # MC rejects with comments -> Back to DRAFT
    res = await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "reject", "comments": "CO statements need Bloom alignment"},
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["current_state"] == "draft"


@pytest.mark.asyncio
async def test_workflow_curriculum_locking(client: AsyncClient, workflow_fixture):
    fx = workflow_fixture
    course = fx["course"]
    fac = fx["fac"]
    mc = fx["mc"]
    hod = fx["hod"]
    bos = fx["bos"]

    # Fast forward to BOS_APPROVED
    client.cookies.set("obe_session", sign_session(fac.id))
    await client.post(f"/workflows/entity/course/{course.id}/transition", json={"action": "submit"})
    client.cookies.set("obe_session", sign_session(mc.id))
    await client.post(f"/workflows/entity/course/{course.id}/transition", json={"action": "approve_mc"})
    client.cookies.set("obe_session", sign_session(hod.id))
    await client.post(f"/workflows/entity/course/{course.id}/transition", json={"action": "approve_hod"})
    client.cookies.set("obe_session", sign_session(bos.id))
    await client.post(f"/workflows/entity/course/{course.id}/transition", json={"action": "approve_bos"})

    # Attempting to add CO to a BoS Approved course -> 422 Locked Error
    client.cookies.set("obe_session", sign_session(fac.id))
    res = await client.post(
        f"/courses/{course.id}/cos",
        json={"code": "CO1", "statement": "New outcome statement", "bloom": "k3"},
    )
    assert res.status_code in (status.HTTP_422_UNPROCESSABLE_ENTITY, status.HTTP_422_UNPROCESSABLE_CONTENT)
    assert "locked" in res.json()["detail"].lower()


@pytest.mark.asyncio
async def test_pending_workflows_list(client: AsyncClient, workflow_fixture):
    fx = workflow_fixture
    course = fx["course"]
    fac = fx["fac"]
    mc = fx["mc"]

    # Faculty submits
    client.cookies.set("obe_session", sign_session(fac.id))
    await client.post(
        f"/workflows/entity/course/{course.id}/transition",
        json={"action": "submit", "comments": "Submitted course"},
    )

    # MC checks pending items -> Finds course
    client.cookies.set("obe_session", sign_session(mc.id))
    res = await client.get("/workflows/pending")
    assert res.status_code == status.HTTP_200_OK
    pending = res.json()
    assert len(pending) >= 1
    assert any(item["entity_id"] == course.id and item["current_state"] == "submitted" for item in pending)
