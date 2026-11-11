import pytest
from app.models import Enrollment, Student


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


@pytest.mark.asyncio
async def test_attendance_config_endpoints(client, seed):
    await _login(client, seed["iqac1"])

    # 1. Get default config
    r = await client.get("/attendance/config")
    assert r.status_code == 200
    data = r.json()
    assert data["threshold_pct"] == 75.0
    assert data["condonation_min_pct"] == 65.0

    # 2. Update config
    r_put = await client.put("/attendance/config", json={"threshold_pct": 80.0, "condonation_min_pct": 70.0})
    assert r_put.status_code == 200
    assert r_put.json()["threshold_pct"] == 80.0

    # 3. Reject invalid condonation >= threshold
    r_bad = await client.put("/attendance/config", json={"threshold_pct": 70.0, "condonation_min_pct": 75.0})
    assert r_bad.status_code == 422


@pytest.mark.asyncio
async def test_record_attendance_and_roster_metrics(client, seed, reg1, course1, session_factory):
    await _login(client, seed["iqac1"])
    c_id = course1["course"]

    # Create 2 students and enroll them in course1
    async with session_factory() as s:
        s1 = Student(regulation_id=reg1["regulation"], roll_no="24ATT01", name="Student One", tenant_id=seed["c1"])
        s2 = Student(regulation_id=reg1["regulation"], roll_no="24ATT02", name="Student Two", tenant_id=seed["c1"])
        s.add_all([s1, s2])
        await s.flush()
        s_id1, s_id2 = s1.id, s2.id

        e1 = Enrollment(student_id=s_id1, course_id=c_id, term="2026-Odd", tenant_id=seed["c1"])
        e2 = Enrollment(student_id=s_id2, course_id=c_id, term="2026-Odd", tenant_id=seed["c1"])
        s.add_all([e1, e2])
        await s.commit()

    # Session 1: S1 Present, S2 Absent
    sess1 = {
        "course_id": c_id,
        "date": "2026-10-01",
        "slot": "Hour 1",
        "term": "2026-Odd",
        "topic": "Introduction",
        "records": [
            {"student_id": s_id1, "status": "PRESENT"},
            {"student_id": s_id2, "status": "ABSENT"},
        ],
    }
    r1 = await client.post("/attendance/sessions", json=sess1)
    assert r1.status_code == 201, r1.text

    # Session 2: S1 Present, S2 Present
    sess2 = {
        "course_id": c_id,
        "date": "2026-10-02",
        "slot": "Hour 1",
        "term": "2026-Odd",
        "topic": "Basic Concepts",
        "records": [
            {"student_id": s_id1, "status": "PRESENT"},
            {"student_id": s_id2, "status": "PRESENT"},
        ],
    }
    r2 = await client.post("/attendance/sessions", json=sess2)
    assert r2.status_code == 201

    # Verify Roster Metrics
    roster_res = await client.get(f"/attendance/courses/{c_id}/roster")
    assert roster_res.status_code == 200
    roster = roster_res.json()
    assert roster["total_sessions_conducted"] == 2

    st1 = next(s for s in roster["students"] if s["student_id"] == s_id1)
    st2 = next(s for s in roster["students"] if s["student_id"] == s_id2)

    assert st1["present_count"] == 2
    assert st1["attendance_pct"] == 100.0
    assert st1["status"] == "ELIGIBLE"

    assert st2["present_count"] == 1
    assert st2["attendance_pct"] == 50.0
    assert st2["status"] == "DETAINED"

    # Verify Alerts
    alerts_res = await client.get("/attendance/alerts")
    assert alerts_res.status_code == 200
    alerts = alerts_res.json()
    assert any(a["student_id"] == s_id2 for a in alerts)

    # Verify Course Options carry Year, Semester, Program Duration (2/3/4/5 Yr), Regulation Year, Program & Dept details
    opts_res = await client.get("/sync/excel/options/courses")
    assert opts_res.status_code == 200
    opt = next(o for o in opts_res.json() if o["id"] == c_id)
    assert opt["semester"] >= 1
    assert opt["year_of_study"] >= 1
    assert opt["program_duration_years"] >= 2
    assert "regulation_code" in opt and "regulation_year" in opt and "program_name" in opt

    # Also verify creating a 3-year degree program (e.g. B.Sc) vs 2-year PG propagates duration_years cleanly
    p_bsc = await client.post(
        "/org/programs",
        json={
            "department_id": reg1["department"],
            "name": "B.Sc Physics",
            "level": "UG",
            "degree": "B.Sc",
            "duration_years": 3,
        },
    )
    assert p_bsc.status_code == 201 and p_bsc.json()["duration_years"] == 3

    # Verify Campus 360 Student Profile shows full Present/Absent counts, Semester/Term breakdown, and Date Log
    r_360 = await client.get(f"/sis/students/{s_id2}/360")
    assert r_360.status_code == 200, r_360.text
    att_360 = r_360.json()["campus_summary"]["attendance"]
    assert att_360["sessions_total"] == 2
    assert att_360["sessions_attended"] == 1
    assert att_360["present_count"] == 1
    assert att_360["absent_count"] == 1
    assert att_360["percentage"] == 50.0
    assert len(att_360["courses"]) == 1
    assert att_360["courses"][0]["course_id"] == c_id
    assert att_360["courses"][0]["term"] == "2026-Odd"
    assert att_360["courses"][0]["absent_count"] == 1
    assert len(att_360["records"]) == 2
    statuses_by_date = {rec["date"]: rec["status"] for rec in att_360["records"]}
    assert statuses_by_date == {"2026-10-01": "ABSENT", "2026-10-02": "PRESENT"}


@pytest.mark.asyncio
async def test_attendance_cross_tenant_isolation(client, seed, course1):
    # Tenant 2 tries to record attendance for Tenant 1's course
    await _login(client, seed["iqac2"])

    sess = {
        "course_id": course1["course"],
        "date": "2026-10-01",
        "slot": "Hour 1",
        "term": "2026-Odd",
        "records": [],
    }
    r = await client.post("/attendance/sessions", json=sess)
    assert r.status_code == 404
