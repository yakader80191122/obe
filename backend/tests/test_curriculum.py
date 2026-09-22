import pytest
from app.enums import CQIStatus, CQITargetKind
from app.models import CQIAction, Course, CurriculumRevisionLog
from app.enums import CoursePart
from tests.conftest import login


@pytest.mark.asyncio
async def test_curriculum_revision_crud(client, reg1, session_factory):
    tid = reg1["tenant"]
    reg_id = reg1["regulation"]

    # Seed a course
    async with session_factory() as s:
        c = Course(
            regulation_id=reg_id,
            code="CS201",
            title="Data Structures",
            credits=4,
            part=CoursePart.PART_III,
            semester=3,
            tenant_id=tid,
        )
        s.add(c)
        await s.commit()
        course_id = c.id

    await login(client, "iqac@alpha.edu")

    # 1. Create a BoS revision
    payload = {
        "course_id": course_id,
        "meeting_no": "BoS-2026-01",
        "meeting_date": "2026-08-15",
        "agenda_item": "Incorporate Graph Algorithms & Dynamic Programming",
        "revision_type": "Syllabus Content Addition",
        "recommendation": "Expand Unit IV with practical lab exercises",
        "action_taken": "Added 8 lecture hours on Dijkstra and Bellman-Ford",
        "effective_term": "2026-ODD",
        "status": "PROPOSED",
    }
    resp = await client.post(f"/regulations/{reg_id}/curriculum-revisions", json=payload)
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["meeting_no"] == "BoS-2026-01"
    assert data["course_code"] == "CS201"
    assert data["status"] == "PROPOSED"
    rev_id = data["id"]

    # 2. List revisions
    list_resp = await client.get(f"/regulations/{reg_id}/curriculum-revisions")
    assert list_resp.status_code == 200
    revs = list_resp.json()
    assert len(revs) >= 1
    assert any(r["id"] == rev_id for r in revs)

    # 3. Filter by course
    filt_resp = await client.get(f"/regulations/{reg_id}/curriculum-revisions?course_id={course_id}")
    assert filt_resp.status_code == 200
    assert len(filt_resp.json()) == 1

    # 4. Patch revision
    patch_resp = await client.patch(
        f"/curriculum-revisions/{rev_id}",
        json={"status": "BOS_APPROVED", "action_taken": "Approved by BoS and ratified by Academic Council"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "BOS_APPROVED"
    assert patch_resp.json()["action_taken"] == "Approved by BoS and ratified by Academic Council"

    # 5. Get single revision
    get_resp = await client.get(f"/curriculum-revisions/{rev_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == rev_id

    # 6. Delete revision
    del_resp = await client.delete(f"/curriculum-revisions/{rev_id}")
    assert del_resp.status_code == 204

    # Verify gone
    get_gone = await client.get(f"/curriculum-revisions/{rev_id}")
    assert get_gone.status_code == 404


@pytest.mark.asyncio
async def test_escalate_cqi_to_bos(client, reg1, session_factory):
    tid = reg1["tenant"]
    reg_id = reg1["regulation"]

    # Seed CQIAction with attainment gap
    async with session_factory() as s:
        cqi = CQIAction(
            regulation_id=reg_id,
            term="2026-ODD",
            target_kind=CQITargetKind.CO,
            target_id=101,
            target_code="CO3",
            course_id=None,
            observed_level=1.2,
            target_level=2.0,
            diagnosis="Students struggled with tree balance operations in exam questions.",
            action="Introduce interactive visualizations and hands-on coding assignments.",
            status=CQIStatus.APPROVED,
            tenant_id=tid,
        )
        s.add(cqi)
        await s.commit()
        cqi_id = cqi.id

    await login(client, "iqac@alpha.edu")

    # Escalate to BoS
    escalate_payload = {
        "meeting_no": "BoS-2026-02",
        "meeting_date": "2026-09-01",
        "effective_term": "2026-ODD",
        "revision_type": "Pedagogy Change",
    }
    resp = await client.post(f"/cqi/actions/{cqi_id}/escalate-bos", json=escalate_payload)
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["cqi_action_id"] == cqi_id
    assert data["cqi_target_code"] == "CO3"
    assert data["cqi_gap_observed"] == 1.2
    assert "CO3 attainment shortfall" in data["agenda_item"]
    assert "Introduce interactive visualizations" in data["action_taken"]


@pytest.mark.asyncio
async def test_curriculum_revision_cross_tenant_isolation(client, reg1, seed, session_factory):
    # Seed revision in tenant 1
    async with session_factory() as s:
        rev = CurriculumRevisionLog(
            tenant_id=reg1["tenant"],
            regulation_id=reg1["regulation"],
            meeting_no="BoS-T1",
            meeting_date="2026-01-01",
            agenda_item="Item T1",
            revision_type="Syllabus Content Addition",
            recommendation="Rec T1",
            action_taken="Action T1",
            effective_term="2026-ODD",
            status="PROPOSED",
        )
        s.add(rev)
        await s.commit()
        rev_id = rev.id

    # Login as tenant 2 (iqac@beta.edu)
    await login(client, seed["iqac2"])

    # Attempt to read tenant 1 revision -> 404
    resp = await client.get(f"/curriculum-revisions/{rev_id}")
    assert resp.status_code == 404

    # Attempt to patch tenant 1 revision -> 404
    resp = await client.patch(f"/curriculum-revisions/{rev_id}", json={"status": "BOS_APPROVED"})
    assert resp.status_code == 404

    # Attempt to list tenant 1 revisions -> 404 (regulation not owned)
    resp = await client.get(f"/regulations/{reg1['regulation']}/curriculum-revisions")
    assert resp.status_code == 404
