import pytest
from app.models import Course, Enrollment, Student
from app.models.examinations import ExamHall, ExamSession, GeneratedExamPaper, SeatingAllocation


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


@pytest.mark.asyncio
async def test_exam_hall_and_session_crud(client, seed):
    await _login(client, seed["iqac1"])

    # 1. Create Hall
    r_hall = await client.post("/examinations/halls", json={
        "hall_code": "LH-301",
        "name": "Lecture Hall 301",
        "rows": 4,
        "cols": 5,
        "seats_per_bench": 2,
    })
    assert r_hall.status_code == 201
    h_data = r_hall.json()
    assert h_data["hall_code"] == "LH-301"
    assert h_data["total_capacity"] == 40  # 4 * 5 * 2

    # Duplicate hall code rejection
    r_dup = await client.post("/examinations/halls", json={
        "hall_code": "LH-301",
        "name": "Duplicate Hall",
        "rows": 2,
        "cols": 2,
        "seats_per_bench": 1,
    })
    assert r_dup.status_code == 409

    # List halls
    r_list = await client.get("/examinations/halls")
    assert r_list.status_code == 200
    assert any(h["hall_code"] == "LH-301" for h in r_list.json())

    # 2. Create Session
    r_sess = await client.post("/examinations/sessions", json={
        "name": "Nov 2026 End-Sem Session 1",
        "session_date": "2026-11-15",
        "slot": "FN",
        "academic_year": "2026-2027",
    })
    assert r_sess.status_code == 201
    assert r_sess.json()["slot"] == "FN"

    # List sessions
    r_sess_list = await client.get("/examinations/sessions?academic_year=2026-2027")
    assert r_sess_list.status_code == 200
    assert len(r_sess_list.json()) >= 1


@pytest.mark.asyncio
async def test_question_paper_generator(client, seed, course1):
    await _login(client, seed["iqac1"])
    c_id = course1["course"]

    r = await client.post("/examinations/paper/generate", json={
        "course_id": c_id,
        "title": "Semester End Examination - CS101",
        "duration_minutes": 180,
        "max_marks": 100.0,
    })
    assert r.status_code == 201, r.text
    paper = r.json()
    assert "CS101" in paper["title"]
    assert paper["max_marks"] == 100.0

    bp = paper["blueprint"]
    assert "header" in bp
    assert "part_a" in bp
    assert "part_b" in bp
    assert "part_c" in bp
    assert len(bp["part_a"]["questions"]) == 10
    assert len(bp["part_b"]["questions"]) == 5

    # Bloom's level distribution should be populated
    assert "metrics" in bp
    assert "bloom_distribution" in bp["metrics"]

    # Retrieve saved paper
    p_id = paper["id"]
    r_get = await client.get(f"/examinations/paper/{p_id}")
    assert r_get.status_code == 200
    assert r_get.json()["id"] == p_id


@pytest.mark.asyncio
async def test_anti_cheating_seating_allocation(client, seed, reg1, course1, session_factory):
    await _login(client, seed["iqac1"])
    c_id1 = course1["course"]

    # Create a second course for interleaving
    from app.enums import CoursePart
    async with session_factory() as s:
        c2 = Course(
            regulation_id=reg1["regulation"],
            code="CS102",
            title="Data Structures",
            credits=4,
            part=CoursePart.PART_III,
            semester=2,
            tenant_id=seed["c1"],
        )
        s.add(c2)
        await s.flush()
        c_id2 = c2.id

        # Create students: 3 in Course 1, 3 in Course 2
        s1 = Student(regulation_id=reg1["regulation"], roll_no="26CS001", name="Alice", tenant_id=seed["c1"])
        s2 = Student(regulation_id=reg1["regulation"], roll_no="26CS002", name="Bob", tenant_id=seed["c1"])
        s3 = Student(regulation_id=reg1["regulation"], roll_no="26CS003", name="Charlie", tenant_id=seed["c1"])
        s4 = Student(regulation_id=reg1["regulation"], roll_no="26CS101", name="David", tenant_id=seed["c1"])
        s5 = Student(regulation_id=reg1["regulation"], roll_no="26CS102", name="Eve", tenant_id=seed["c1"])
        s6 = Student(regulation_id=reg1["regulation"], roll_no="26CS103", name="Frank", tenant_id=seed["c1"])
        s.add_all([s1, s2, s3, s4, s5, s6])
        await s.flush()

        # Enroll in Course 1 and Course 2
        e1 = Enrollment(student_id=s1.id, course_id=c_id1, term="2026-Odd", tenant_id=seed["c1"])
        e2 = Enrollment(student_id=s2.id, course_id=c_id1, term="2026-Odd", tenant_id=seed["c1"])
        e3 = Enrollment(student_id=s3.id, course_id=c_id1, term="2026-Odd", tenant_id=seed["c1"])
        e4 = Enrollment(student_id=s4.id, course_id=c_id2, term="2026-Odd", tenant_id=seed["c1"])
        e5 = Enrollment(student_id=s5.id, course_id=c_id2, term="2026-Odd", tenant_id=seed["c1"])
        e6 = Enrollment(student_id=s6.id, course_id=c_id2, term="2026-Odd", tenant_id=seed["c1"])
        s.add_all([e1, e2, e3, e4, e5, e6])

        # Create Hall (2 rows x 2 cols x 2 seats per bench = 8 seats)
        hall = ExamHall(
            tenant_id=seed["c1"],
            hall_code="LH-401",
            name="Hall 401",
            rows=2,
            cols=2,
            seats_per_bench=2,
            total_capacity=8,
        )
        s.add(hall)

        # Create Session
        from datetime import date
        sess = ExamSession(
            tenant_id=seed["c1"],
            name="Mid-Term Nov 2026",
            session_date=date(2026, 11, 20),
            slot="FN",
            academic_year="2026-2027",
        )
        s.add(sess)
        await s.commit()

        hall_id = hall.id
        sess_id = sess.id

    # Run Anti-Cheating Seating Generation
    r_seat = await client.post("/examinations/seating/generate", json={
        "exam_session_id": sess_id,
        "hall_ids": [hall_id],
        "course_ids": [c_id1, c_id2],
        "term": "2026-Odd",
    })
    assert r_seat.status_code == 200, r_seat.text
    res = r_seat.json()
    assert res["total_allocated"] == 6

    # Verify Door Seating Chart & Invigilator Sheet
    r_door = await client.get(f"/examinations/seating/{sess_id}/halls/{hall_id}")
    assert r_door.status_code == 200
    door_data = r_door.json()
    assert door_data["total_seated"] == 6
    seats = door_data["seats"]

    # Verify checkerboard anti-cheating property:
    # On bench 1 (position 1 & 2), the course codes must be DIFFERENT!
    bench1_seats = [s for s in seats if s["bench_no"] == 1]
    if len(bench1_seats) == 2:
        assert bench1_seats[0]["course_code"] != bench1_seats[1]["course_code"]
