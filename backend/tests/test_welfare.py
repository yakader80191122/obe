"""Tests for Phase 13 (Module #12): Student Support, Mentoring & Grievance Redressal."""
from datetime import date
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_welfare_school_vs_college_statutory_cells_and_mentoring_ratio(client, seed, reg1):
    # College (Alpha) seeds Anti-Ragging, POSH/ICC, SC/ST cells
    await login(client, seed["iqac1"])
    cats1 = {c["code"] for c in (await client.get("/welfare/grievance-categories")).json()}
    assert {"ANTI_RAGGING", "POSH_ICC", "SC_ST", "GENERAL"}.issubset(cats1)

    # Create two faculty mentors & two students
    m1 = (await client.post("/users", json={"email": "mentor1@alpha.edu", "password": "pw", "role": "faculty"})).json()["id"]
    m2 = (await client.post("/users", json={"email": "mentor2@alpha.edu", "password": "pw", "role": "faculty"})).json()["id"]
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26WL01", "name": "Ananya"})).json()["id"]
    st2 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26WL02", "name": "Rishi"})).json()["id"]

    # Bulk pair both students with Mentor 1
    r_pair = await client.post("/welfare/mentoring/pair", json={
        "mentor_user_id": m1, "student_ids": [st1, st2], "notes": "First year mentor group",
    })
    assert r_pair.status_code == 201 and r_pair.json()["paired_count"] == 2

    ana = (await client.get("/welfare/analytics")).json()
    assert ana["active_mentors"] == 1
    assert ana["paired_mentees"] == 2
    assert ana["avg_mentees_per_mentor"] == 2.0
    assert ana["nba_ratio_compliant"] is True

    # Reassigning st2 to Mentor 2 keeps total paired_mentees == 2 (clean reassignment)
    await client.post("/welfare/mentoring/pair", json={"mentor_user_id": m2, "student_ids": [st2]})
    ana2 = (await client.get("/welfare/analytics")).json()
    assert ana2["active_mentors"] == 2 and ana2["paired_mentees"] == 2

    # Log PTM & Academic Risk counseling sessions
    r_sess = await client.post("/welfare/mentoring/sessions", json={
        "student_id": st1, "session_type": "PTM",
        "topics_discussed": "Discussed CAT-1 performance and attendance improvement",
        "action_plan": "Attend morning remedial tutorial", "parent_attended": True, "attendance_risk_flag": True,
    })
    assert r_sess.status_code == 201

    # School (Beta) configured by Super Admin seeds Anti-Bullying & Child Safety cell
    await login(client, seed["admin"])
    await client.put(f"/colleges/{seed['c2']}/config", json={"institution_type": "SCHOOL_K12", "apply_preset_defaults": True})
    await login(client, seed["iqac2"])
    cats2 = {c["code"] for c in (await client.get("/welfare/grievance-categories")).json()}
    assert {"ANTI_BULLY", "TRANSPORT_SAFETY"}.issubset(cats2)
    assert "ANTI_RAGGING" not in cats2


@pytest.mark.asyncio
async def test_anonymous_grievance_confidential_notes_and_sla_workflow(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")
    cats = {c["code"]: c["id"] for c in (await client.get("/welfare/grievance-categories")).json()}

    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26ANON01", "name": "Protected Kid"})).json()["id"]
    await client.post("/users", json={"email": "anon.kid@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": stu_role_id, "linked_student_id": st1})

    # Student submits an anonymous urgent Anti-Ragging report
    await login(client, "anon.kid@alpha.edu")
    r_sub = await client.post("/welfare/grievances", json={
        "category_id": cats["ANTI_RAGGING"],
        "subject": "Hostel corridor bullying incident",
        "description": "Senior students disturbed fresher room late night.",
        "priority": "URGENT",
        "is_anonymous": True,
    })
    assert r_sub.status_code == 201
    t_id = r_sub.json()["id"]

    # Grievance resolver sees Anonymous identity (not student roll/email!)
    await login(client, seed["iqac1"])
    all_t = (await client.get("/welfare/grievances")).json()
    assert len(all_t) == 1
    assert all_t[0]["reporter_label"] == "Anonymous Reporter"
    assert all_t[0]["student_roll_no"] is None

    # Committee posts 1 confidential internal note + 1 public reply + marks RESOLVED
    await client.post(f"/welfare/grievances/{t_id}/comments", json={
        "comment_text": "Internal CCTV review requested from Chief Security", "is_internal_note": True,
    })
    await client.post(f"/welfare/grievances/{t_id}/comments", json={
        "comment_text": "Anti-Ragging squad deployed; floor warden patrolling tonight.", "is_internal_note": False,
    })
    r_upd = await client.post(f"/welfare/grievances/{t_id}/update", json={
        "status": "RESOLVED", "resolution_summary": "Warning issued & floor security increased.",
    })
    assert r_upd.status_code == 200 and r_upd.json()["status"] == "RESOLVED"

    # Student sees public reply and resolution summary, NEVER sees internal investigation notes!
    await login(client, "anon.kid@alpha.edu")
    detail = (await client.get(f"/welfare/grievances/{t_id}")).json()
    assert detail["status"] == "RESOLVED"
    assert len(detail["comments"]) == 1
    assert "Anti-Ragging squad" in detail["comments"][0]["comment_text"]


@pytest.mark.asyncio
async def test_welfare_dynamic_rbac_faculty_student_isolation(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")
    warden_id = next(r["id"] for r in roles if r["code"] == "HOSTEL_WARDEN")

    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26RB01", "name": "Mentee One"})).json()["id"]
    await client.post("/users", json={"email": "fac.m@alpha.edu", "password": "pw", "role": "faculty"})
    await client.post("/users", json={"email": "stu.m@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": stu_role_id, "linked_student_id": st1})
    await client.post("/users", json={"email": "warden.w@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": warden_id})

    # Faculty can pair/log sessions and submit own ticket, but CANNOT list/resolve others' grievances (403)
    await login(client, "fac.m@alpha.edu")
    assert (await client.get("/welfare/grievances")).status_code == 403
    fac_ticket = (await client.post("/welfare/grievances", json={"subject": "Lab Projector", "description": "Broken bulb"})).json()

    # Student submits ticket & checks mentor portal
    await login(client, "stu.m@alpha.edu")
    stu_ticket = (await client.post("/welfare/grievances", json={"subject": "Library AC", "description": "Warm reading hall"})).json()
    assert (await client.get("/welfare/grievances")).status_code == 403
    assert (await client.get(f"/welfare/grievances/{fac_ticket['id']}")).status_code == 403
    assert (await client.get("/welfare/mentoring/assignments")).status_code == 403
    assert (await client.post("/welfare/mentoring/sessions", json={"student_id": st1, "topics_discussed": "Spoof"})).status_code == 403
    assert (await client.post(f"/welfare/grievances/{stu_ticket['id']}/comments", json={"comment_text": "Leak", "is_internal_note": True})).status_code == 403

    # Warden (who has welfare.grievance.resolve) can investigate & resolve grievances!
    await login(client, "warden.w@alpha.edu")
    assert (await client.get("/welfare/grievances")).status_code == 200
    assert (await client.post(f"/welfare/grievances/{stu_ticket['id']}/update", json={"status": "IN_REVIEW"})).status_code == 200


@pytest.mark.asyncio
async def test_welfare_cross_tenant_isolation(client, seed, reg1):
    await login(client, seed["iqac1"])
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26WX1", "name": "Alpha Kid"})).json()["id"]
    sess = (await client.post("/welfare/mentoring/sessions", json={"student_id": st1, "topics_discussed": "Alpha private note"})).json()
    tk = (await client.post("/welfare/grievances", json={"subject": "Alpha Secret", "description": "Private grievance"})).json()

    await login(client, seed["iqac2"])
    assert len((await client.get("/welfare/mentoring/sessions")).json()) == 0
    assert len((await client.get("/welfare/grievances")).json()) == 0
    assert (await client.get(f"/welfare/grievances/{tk['id']}")).status_code == 404
    assert (await client.post(f"/welfare/grievances/{tk['id']}/update", json={"status": "CLOSED"})).status_code == 404

