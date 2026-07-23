async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _assessment(client, course_id):
    return (await client.post(f"/courses/{course_id}/assessments",
            json={"kind": "internal_test", "name": "CT1", "term": "2024-ODD"})).json()["id"]


async def test_create_assessment_and_question(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    aid = await _assessment(client, course1["course"])
    q = await client.post(f"/assessments/{aid}/questions", json={
        "co_id": course1["co"], "number": "1a", "max_marks": 5, "bloom": "k3"})
    assert q.status_code == 201, q.text
    assert q.json()["max_marks"] == 5
    listing = await client.get(f"/assessments/{aid}/questions")
    assert [x["number"] for x in listing.json()] == ["1a"]


async def test_bad_kind_rejected(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    r = await client.post(f"/courses/{course1['course']}/assessments",
                          json={"kind": "quiz", "name": "x", "term": "t"})
    assert r.status_code == 422


async def test_question_co_from_other_course_rejected(client, seed, reg1, course1, session_factory):
    # Create a CO under a *different* course; tagging it must 404.
    from app.enums import Bloom, CoursePart
    from app.models import CO, Course
    async with session_factory() as s:
        other = Course(regulation_id=reg1["regulation"], code="CS102", title="x",
                       credits=3, part=CoursePart.PART_III, semester=1, tenant_id=reg1["tenant"])
        s.add(other)
        await s.flush()
        co2 = CO(course_id=other.id, code="CO1", statement="x", bloom=Bloom.K2,
                 tenant_id=reg1["tenant"])
        s.add(co2)
        await s.commit()
        foreign_co = co2.id
    await _login(client, seed["iqac1"])
    aid = await _assessment(client, course1["course"])
    r = await client.post(f"/assessments/{aid}/questions", json={
        "co_id": foreign_co, "number": "1", "max_marks": 5, "bloom": "k3"})
    assert r.status_code == 404


async def test_faculty_can_create_assessment(client, seed, reg1, course1, session_factory):
    from app.enums import Role
    from app.models import User, CourseAssignment
    from app.security import hash_password
    async with session_factory() as s:
        fac = User(email="fac@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"])
        s.add(fac)
        await s.commit()
        await s.refresh(fac)
        s.add(CourseAssignment(user_id=fac.id, course_id=course1["course"], tenant_id=seed["c1"]))
        await s.commit()
    await _login(client, "fac@alpha.edu")
    r = await client.post(f"/courses/{course1['course']}/assessments",
                          json={"kind": "assignment", "name": "A1", "term": "2024-ODD"})
    assert r.status_code == 201, r.text

