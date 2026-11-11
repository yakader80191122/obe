"""Tests for Phase 9 (Module #4): Course Registration & Automated Timetable Engine."""
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_rooms_bell_schedule_sections_and_clash_detection(client, seed, reg1, course1, session_factory):
    from app.enums import Bloom, CoursePart, Role
    from app.models import CO, Course, User
    from app.security import hash_password

    async with session_factory() as s:
        fac = User(email="fac1@alpha.edu", password_hash=hash_password("pw"), role=Role.FACULTY, college_id=seed["c1"])
        c2 = Course(regulation_id=reg1["regulation"], code="CS102", title="Discrete Math", credits=4, part=CoursePart.PART_III, semester=1, tenant_id=seed["c1"])
        s.add_all([fac, c2])
        await s.commit()
        await s.refresh(fac)
        await s.refresh(c2)
        fac_id, course2_id = fac.id, c2.id

    # Super Admin sets Alpha to SCHOOL_K12 briefly & IQAC seeds school bell schedule (08:30 start)
    await login(client, seed["admin"])
    await client.put(f"/colleges/{seed['c1']}/config", json={"institution_type": "SCHOOL_K12", "apply_preset_defaults": True})
    await login(client, seed["iqac1"])
    r_per = await client.post("/timetable/periods/seed-defaults")
    assert r_per.status_code == 200
    assert r_per.json()[0]["start_time"] == "08:30"

    # Create rooms & two sections
    room1 = (await client.post("/timetable/rooms", json={"code": "LH-101", "name": "Lecture Hall 101", "capacity": 60})).json()["id"]
    room2 = (await client.post("/timetable/rooms", json={"code": "LH-102", "name": "Lecture Hall 102", "capacity": 60})).json()["id"]
    sec1 = (await client.post("/timetable/sections", json={"regulation_id": reg1["regulation"], "term": "2026-Odd", "semester": 1, "code": "10-A", "name": "Grade 10-A", "homeroom_id": room1})).json()["id"]
    sec2 = (await client.post("/timetable/sections", json={"regulation_id": reg1["regulation"], "term": "2026-Odd", "semester": 1, "code": "10-B", "name": "Grade 10-B", "homeroom_id": room2})).json()["id"]

    # Schedule valid slot for Section 1
    ok = await client.post("/timetable/entries", json={
        "term": "2026-Odd", "section_id": sec1, "course_id": course1["course"],
        "faculty_id": fac_id, "room_id": room1, "day_of_week": "MON", "period_number": 1,
    })
    assert ok.status_code == 201, ok.text

    # 1. Section clash (sec1 already busy MON P1) -> 409
    clash_sec = await client.post("/timetable/entries", json={
        "term": "2026-Odd", "section_id": sec1, "course_id": course2_id,
        "faculty_id": None, "room_id": room2, "day_of_week": "MON", "period_number": 1,
    })
    assert clash_sec.status_code == 409 and "Section collision" in clash_sec.json()["detail"]

    # 2. Faculty clash (fac1 teaching sec1 on MON P1, cannot teach sec2 MON P1) -> 409
    clash_fac = await client.post("/timetable/entries", json={
        "term": "2026-Odd", "section_id": sec2, "course_id": course2_id,
        "faculty_id": fac_id, "room_id": room2, "day_of_week": "MON", "period_number": 1,
    })
    assert clash_fac.status_code == 409 and "Faculty collision" in clash_fac.json()["detail"]

    # 3. Room clash (room1 occupied by sec1 MON P1, sec2 cannot book room1 MON P1) -> 409
    clash_room = await client.post("/timetable/entries", json={
        "term": "2026-Odd", "section_id": sec2, "course_id": course2_id,
        "faculty_id": None, "room_id": room1, "day_of_week": "MON", "period_number": 1,
    })
    assert clash_room.status_code == 409 and "Room collision" in clash_room.json()["detail"]


@pytest.mark.asyncio
async def test_automated_clash_free_timetable_generator(client, seed, reg1, course1, session_factory):
    from app.enums import CoursePart, Role
    from app.models import Course, User
    from app.security import hash_password

    async with session_factory() as s:
        fac = User(email="shared.prof@alpha.edu", password_hash=hash_password("pw"), role=Role.FACULTY, college_id=seed["c1"])
        c2 = Course(regulation_id=reg1["regulation"], code="CS102", title="Algorithms", credits=4, part=CoursePart.PART_III, semester=1, tenant_id=seed["c1"])
        s.add_all([fac, c2])
        await s.commit()
        await s.refresh(fac)
        await s.refresh(c2)
        fac_id, course2_id = fac.id, c2.id

    await login(client, seed["iqac1"])
    r1 = (await client.post("/timetable/rooms", json={"code": "R201", "name": "Room 201"})).json()["id"]
    r2 = (await client.post("/timetable/rooms", json={"code": "R202", "name": "Room 202"})).json()["id"]
    sec_a = (await client.post("/timetable/sections", json={"regulation_id": reg1["regulation"], "term": "2026-Odd", "semester": 1, "code": "CSE-A", "name": "CSE Batch A", "homeroom_id": r1})).json()["id"]
    sec_b = (await client.post("/timetable/sections", json={"regulation_id": reg1["regulation"], "term": "2026-Odd", "semester": 1, "code": "CSE-B", "name": "CSE Batch B", "homeroom_id": r2})).json()["id"]

    # Auto-generate Section A (4 hrs CS101 with shared fac + 3 hrs CS102)
    gen_a = await client.post("/timetable/auto-generate", json={
        "section_id": sec_a, "term": "2026-Odd", "working_days": ["MON", "TUE", "WED", "THU", "FRI"],
        "course_specs": [
            {"course_id": course1["course"], "faculty_id": fac_id, "room_id": r1, "hours_per_week": 4},
            {"course_id": course2_id, "faculty_id": None, "room_id": r1, "hours_per_week": 3},
        ],
    })
    assert gen_a.status_code == 200 and gen_a.json()["scheduled_count"] == 7

    # Auto-generate Section B ALSO using shared fac_id (must automatically pick non-colliding slots!)
    gen_b = await client.post("/timetable/auto-generate", json={
        "section_id": sec_b, "term": "2026-Odd", "working_days": ["MON", "TUE", "WED", "THU", "FRI"],
        "course_specs": [
            {"course_id": course1["course"], "faculty_id": fac_id, "room_id": r2, "hours_per_week": 4},
        ],
    })
    assert gen_b.status_code == 200 and gen_b.json()["scheduled_count"] == 4

    # Verify zero faculty clashes across entire tenant
    all_entries = (await client.get("/timetable/entries?term=2026-Odd")).json()
    fac_slots = [(e["day_of_week"], e["period_number"]) for e in all_entries if e["faculty_id"] == fac_id]
    assert len(fac_slots) == 8
    assert len(set(fac_slots)) == 8  # All 8 faculty hours occupy distinct (day, period) pairs!


@pytest.mark.asyncio
async def test_cbcs_course_registration_rules_and_student_portal(client, seed, reg1, course1, session_factory):
    from app.enums import CoursePart
    from app.models import Course, Student

    async with session_factory() as s:
        prereq_done = Course(regulation_id=reg1["regulation"], code="CS100", title="Bridge Math", credits=3, part=CoursePart.PART_III, semester=1, tenant_id=seed["c1"])
        adv_course = Course(regulation_id=reg1["regulation"], code="CS301", title="AI Systems", credits=4, part=CoursePart.PART_III, semester=3, tenant_id=seed["c1"])
        capped_course = Course(regulation_id=reg1["regulation"], code="CS302", title="Cloud Lab", credits=4, part=CoursePart.PART_III, semester=3, tenant_id=seed["c1"])
        stu1 = Student(regulation_id=reg1["regulation"], roll_no="26CS01", name="Stu One", tenant_id=seed["c1"])
        stu2 = Student(regulation_id=reg1["regulation"], roll_no="26CS02", name="Stu Two", tenant_id=seed["c1"])
        s.add_all([prereq_done, adv_course, capped_course, stu1, stu2])
        await s.commit()
        for x in (prereq_done, adv_course, capped_course, stu1, stu2):
            await s.refresh(x)
        p_cid, adv_cid, cap_cid, st1, st2 = prereq_done.id, adv_course.id, capped_course.id, stu1.id, stu2.id

    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")

    # Configure window with max_credits = 6
    await client.post("/registrations/windows", json={
        "regulation_id": reg1["regulation"], "term": "2026-Odd", "title": "CBCS Window",
        "mode": "CBCS_ELECTIVE", "min_credits": 2, "max_credits": 6, "is_open": True,
    })

    # Configure adv_cid requiring prerequisite p_cid; and cap_cid limited to 1 seat!
    await client.post("/registrations/quotas", json={"course_id": adv_cid, "term": "2026-Odd", "max_seats": 30, "is_elective": True, "prerequisite_course_id": p_cid})
    await client.post("/registrations/quotas", json={"course_id": cap_cid, "term": "2026-Odd", "max_seats": 1, "is_elective": True})

    # 1. Stu1 tries registering adv_cid WITHOUT completing prerequisite p_cid -> 422
    r_prereq_fail = await client.post("/registrations/register", json={"student_id": st1, "course_id": adv_cid, "term": "2026-Odd"})
    assert r_prereq_fail.status_code == 422 and "Prerequisite" in r_prereq_fail.json()["detail"]

    # 2. Seed student portal login for st1 and test self-registration + OBE enrollment sync
    roles = (await client.get("/institution/roles")).json()
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")
    await client.post("/users", json={
        "email": "st1.portal@alpha.edu", "password": "pw", "role": "faculty",
        "custom_role_id": stu_role_id, "linked_student_id": st1,
    })

    # Stu1 registers cap_cid (4 credits <= 6 max) -> APPROVED & takes the 1 seat
    await login(client, "st1.portal@alpha.edu")
    r_ok = await client.post("/registrations/register", json={"student_id": st1, "course_id": cap_cid, "term": "2026-Odd"})
    assert r_ok.status_code == 201 and r_ok.json()["status"] == "APPROVED"

    # Stu1 trying to register FOR st2 must return 403!
    r_forbid = await client.post("/registrations/register", json={"student_id": st2, "course_id": course1["course"], "term": "2026-Odd"})
    assert r_forbid.status_code == 403

    # Stu1 trying to register another 4-credit course (total 8 > 6 max_credits) -> 422!
    r_cap_fail = await client.post("/registrations/register", json={"student_id": st1, "course_id": course1["course"], "term": "2026-Odd"})
    assert r_cap_fail.status_code == 422 and "credit cap" in r_cap_fail.json()["detail"]

    # Switch back to IQAC: verify Core OBE Enrollment automatically contains st1 in cap_cid,
    # and registering st2 in cap_cid places st2 on WAITLISTED!
    await login(client, seed["iqac1"])
    enrolls = (await client.get(f"/courses/{cap_cid}/enrollments")).json()
    assert len(enrolls) == 1 and enrolls[0]["student_id"] == st1

    r_wait = await client.post("/registrations/register", json={"student_id": st2, "course_id": cap_cid, "term": "2026-Odd"})
    assert r_wait.status_code == 201 and r_wait.json()["status"] == "WAITLISTED"

    # School fixed bulk assignment works cleanly
    r_bulk = await client.post("/registrations/bulk-fixed-assign", json={
        "student_ids": [st2], "course_ids": [p_cid], "term": "2026-Odd",
    })
    assert r_bulk.status_code == 201 and r_bulk.json()["assigned_pairs"] == 1


@pytest.mark.asyncio
async def test_timetable_cross_tenant_isolation(client, seed, reg1, course1):
    await login(client, seed["iqac1"])
    r_room = await client.post("/timetable/rooms", json={"code": "ALPHA-1", "name": "Alpha Room"})
    room_id = r_room.json()["id"]
    sec_id = (await client.post("/timetable/sections", json={"regulation_id": reg1["regulation"], "term": "2026-Odd", "semester": 1, "code": "A1", "name": "Sec A1"})).json()["id"]
    entry_id = (await client.post("/timetable/entries", json={"term": "2026-Odd", "section_id": sec_id, "course_id": course1["course"], "room_id": room_id, "day_of_week": "MON", "period_number": 1})).json()["id"]

    await login(client, seed["iqac2"])
    assert (await client.delete(f"/timetable/rooms/{room_id}")).status_code == 404
    assert (await client.delete(f"/timetable/sections/{sec_id}")).status_code == 404
    assert (await client.delete(f"/timetable/entries/{entry_id}")).status_code == 404
    assert len((await client.get("/timetable/entries?term=2026-Odd")).json()) == 0

