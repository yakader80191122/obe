import pytest
from app.enums import Bloom, CoursePart, Role
from app.models import CO, Course, Enrollment, Student, User
from app.models.institution import TenantRole, UserRoleAssignment
from app.security import hash_password
from app.services.institution import seed_recommended_roles


async def _login(client, email: str):
    client.cookies.clear()
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.asyncio
async def test_lms_all_roles_and_student_scoping(client, seed, reg1, course1, session_factory):
    c_id = course1["course"]
    co_id = course1["co"]
    tid = reg1["tenant"]

    async with session_factory() as s:
        await seed_recommended_roles(s, tid, "ENGINEERING_TECH")
        student_role = (
            await s.execute(
                __import__("sqlalchemy").select(TenantRole).where(
                    TenantRole.tenant_id == tid, TenantRole.code == "STUDENT_PORTAL"
                )
            )
        ).scalar_one()

        # Unenrolled second course to confirm student course scoping
        other_course = Course(
            regulation_id=reg1["regulation"],
            code="CS999",
            title="Unenrolled Elective",
            credits=3,
            part=CoursePart.PART_IV,
            semester=5,
            tenant_id=tid,
        )
        s.add(other_course)
        await s.flush()

        stu = Student(
            tenant_id=tid,
            regulation_id=reg1["regulation"],
            roll_no="26CS101",
            name="Test Student",
            email="student@alpha.edu",
        )
        s.add(stu)
        await s.flush()
        s.add(Enrollment(tenant_id=tid, student_id=stu.id, course_id=c_id, term="2026-Odd"))

        pw = hash_password("pw")
        users = [
            User(email="hod@alpha.edu", password_hash=pw, role=Role.HOD, college_id=tid),
            User(email="mc@alpha.edu", password_hash=pw, role=Role.MODULE_COORDINATOR, college_id=tid),
            User(email="bos@alpha.edu", password_hash=pw, role=Role.BOS, college_id=tid),
            User(email="faculty@alpha.edu", password_hash=pw, role=Role.FACULTY, college_id=tid),
            User(email="student@alpha.edu", password_hash=pw, role=Role.FACULTY, college_id=tid),
        ]
        s.add_all(users)
        await s.flush()

        stu_user = users[-1]
        s.add(
            UserRoleAssignment(
                tenant_id=tid,
                user_id=stu_user.id,
                tenant_role_id=student_role.id,
                linked_student_id=stu.id,
            )
        )
        await s.commit()

    # Every academic role can read courses/COs and log/manage LMS items
    for idx, email in enumerate(
        ["iqac@alpha.edu", "hod@alpha.edu", "mc@alpha.edu", "bos@alpha.edu", "faculty@alpha.edu"],
        start=1,
    ):
        await _login(client, email)
        r_courses = await client.get("/lms/courses")
        assert r_courses.status_code == 200
        assert any(c["id"] == c_id for c in r_courses.json())

        r_cos = await client.get(f"/lms/courses/{c_id}/cos")
        assert r_cos.status_code == 200
        assert any(co["id"] == co_id for co in r_cos.json())

        r_log = await client.post(
            f"/lms/courses/{c_id}/lectures",
            json={
                "term": "2026-Odd",
                "lecture_no": idx,
                "delivery_date": f"2026-09-0{idx}",
                "unit": 1,
                "topic": f"Role Topic {idx}",
                "co_id": co_id,
                "pedagogy": "CHALK_AND_TALK",
                "duration_minutes": 60,
            },
        )
        assert r_log.status_code == 201, f"{email} failed POST /lectures: {r_log.text}"

        r_mat = await client.post(
            f"/lms/courses/{c_id}/materials",
            json={
                "title": f"Material {idx}",
                "unit": 1,
                "co_id": co_id,
                "material_type": "LECTURE_NOTES",
                "file_url": f"https://example.edu/m{idx}.pdf",
            },
        )
        assert r_mat.status_code == 201, f"{email} failed POST /materials: {r_mat.text}"

    # Student sees only enrolled course(s) & has read-only access
    await _login(client, "student@alpha.edu")
    r_sc = await client.get("/lms/courses")
    assert r_sc.status_code == 200
    course_ids = [c["id"] for c in r_sc.json()]
    assert c_id in course_ids
    assert other_course.id not in course_ids

    assert (await client.get(f"/lms/courses/{c_id}/lectures?term=2026-Odd")).status_code == 200
    assert (await client.get(f"/lms/courses/{c_id}/materials")).status_code == 200
    assert (await client.get(f"/lms/courses/{c_id}/progress?term=2026-Odd")).status_code == 200
    assert (await client.get(f"/lms/courses/{c_id}/cos")).status_code == 200

    # Student cannot write LMS logs or materials
    assert (
        await client.post(
            f"/lms/courses/{c_id}/lectures",
            json={
                "term": "2026-Odd",
                "lecture_no": 99,
                "delivery_date": "2026-09-20",
                "unit": 1,
                "topic": "Blocked",
                "pedagogy": "CHALK_AND_TALK",
                "duration_minutes": 60,
            },
        )
    ).status_code == 403
    assert (
        await client.post(
            f"/lms/courses/{c_id}/materials",
            json={
                "title": "Blocked",
                "unit": 1,
                "material_type": "LECTURE_NOTES",
            },
        )
    ).status_code == 403


@pytest.mark.asyncio
async def test_examinations_all_roles_and_read_only_student(client, seed, reg1, course1, session_factory):
    c_id1 = course1["course"]
    tid = reg1["tenant"]

    async with session_factory() as s:
        await seed_recommended_roles(s, tid, "ENGINEERING_TECH")
        student_role = (
            await s.execute(
                __import__("sqlalchemy").select(TenantRole).where(
                    TenantRole.tenant_id == tid, TenantRole.code == "STUDENT_PORTAL"
                )
            )
        ).scalar_one()

        c2 = Course(
            regulation_id=reg1["regulation"],
            code="CS102",
            title="Algorithms",
            credits=4,
            part=CoursePart.PART_III,
            semester=2,
            tenant_id=tid,
        )
        s.add(c2)
        await s.flush()
        s.add(CO(tenant_id=tid, course_id=c2.id, code="CO1", statement="Analyze algorithms", bloom=Bloom.K4))

        st1 = Student(tenant_id=tid, regulation_id=reg1["regulation"], roll_no="26CS201", name="Stu A", email="student@alpha.edu")
        st2 = Student(tenant_id=tid, regulation_id=reg1["regulation"], roll_no="26CS202", name="Stu B")
        s.add_all([st1, st2])
        await s.flush()
        s.add_all([
            Enrollment(tenant_id=tid, student_id=st1.id, course_id=c_id1, term="2026-Odd"),
            Enrollment(tenant_id=tid, student_id=st2.id, course_id=c2.id, term="2026-Odd"),
        ])

        pw = hash_password("pw")
        users = [
            User(email="hod@alpha.edu", password_hash=pw, role=Role.HOD, college_id=tid),
            User(email="mc@alpha.edu", password_hash=pw, role=Role.MODULE_COORDINATOR, college_id=tid),
            User(email="bos@alpha.edu", password_hash=pw, role=Role.BOS, college_id=tid),
            User(email="faculty@alpha.edu", password_hash=pw, role=Role.FACULTY, college_id=tid),
            User(email="student@alpha.edu", password_hash=pw, role=Role.FACULTY, college_id=tid),
        ]
        s.add_all(users)
        await s.flush()
        s.add(
            UserRoleAssignment(
                tenant_id=tid,
                user_id=users[-1].id,
                tenant_role_id=student_role.id,
                linked_student_id=st1.id,
            )
        )
        await s.commit()
        c_id2 = c2.id

    # HOD / MC / BoS can create halls, sessions, and run seating
    await _login(client, "hod@alpha.edu")
    r_hall = await client.post("/examinations/halls", json={"hall_code": "LH-901", "name": "Hall 901", "rows": 3, "cols": 3, "seats_per_bench": 2})
    assert r_hall.status_code == 201
    hall_id = r_hall.json()["id"]

    await _login(client, "mc@alpha.edu")
    r_sess = await client.post("/examinations/sessions", json={"name": "Role Exam Day 1", "session_date": "2026-12-10", "slot": "FN", "academic_year": "2026-2027"})
    assert r_sess.status_code == 201
    sess_id = r_sess.json()["id"]

    await _login(client, "bos@alpha.edu")
    r_seat = await client.post(
        "/examinations/seating/generate",
        json={"exam_session_id": sess_id, "hall_ids": [hall_id], "course_ids": [c_id1, c_id2], "term": "2026-Odd"},
    )
    assert r_seat.status_code == 200, r_seat.text

    # Faculty can list courses/papers/halls/sessions and generate blueprint papers, but cannot create halls/seating
    await _login(client, "faculty@alpha.edu")
    assert (await client.get("/examinations/courses")).status_code == 200
    r_paper = await client.post(
        "/examinations/paper/generate",
        json={"course_id": c_id1, "title": "Faculty Paper CS101", "duration_minutes": 180, "max_marks": 100.0},
    )
    assert r_paper.status_code == 201
    assert (await client.post("/examinations/halls", json={"hall_code": "LH-902", "name": "Blocked", "rows": 2, "cols": 2, "seats_per_bench": 2})).status_code == 403
    assert (
        await client.post(
            "/examinations/seating/generate",
            json={"exam_session_id": sess_id, "hall_ids": [hall_id], "course_ids": [c_id1, c_id2], "term": "2026-Odd"},
        )
    ).status_code == 403

    # Student can read courses, halls, sessions, saved papers, and door seating chart, but cannot mutate
    await _login(client, "student@alpha.edu")
    assert (await client.get("/examinations/courses")).status_code == 200
    assert (await client.get("/examinations/halls")).status_code == 200
    assert (await client.get("/examinations/sessions")).status_code == 200
    r_papers = await client.get("/examinations/papers")
    assert r_papers.status_code == 200 and len(r_papers.json()) >= 1
    assert (await client.get(f"/examinations/seating/{sess_id}/halls/{hall_id}")).status_code == 200
    assert (
        await client.post("/examinations/paper/generate", json={"course_id": c_id1, "title": "No", "duration_minutes": 180, "max_marks": 100.0})
    ).status_code == 403
