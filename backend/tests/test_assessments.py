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


async def test_update_assessment(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    aid = await _assessment(client, course1["course"])
    
    r = await client.put(f"/assessments/{aid}", json={
        "name": "Updated CAT1",
        "duration": "1.5 Hours",
        "instructions": "Answer all questions cleanly"
    })
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["name"] == "Updated CAT1"
    assert data["duration"] == "1.5 Hours"
    assert data["instructions"] == "Answer all questions cleanly"
    
    get_res = await client.get(f"/assessments/{aid}")
    assert get_res.json()["duration"] == "1.5 Hours"


async def test_batch_save_questions(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    aid = await _assessment(client, course1["course"])
    
    q_init = await client.post(f"/assessments/{aid}/questions", json={
        "co_id": course1["co"], "number": "Q1", "max_marks": 5, "bloom": "k3"
    })
    assert q_init.status_code == 201
    q1_id = q_init.json()["id"]
    
    batch_res = await client.post(f"/assessments/{aid}/questions/batch", json=[
        {
            "id": q1_id,
            "co_id": course1["co"],
            "number": "Q1_Updated",
            "max_marks": 10,
            "bloom": "k4",
            "text": "Detailed question text for Q1",
            "section": "Section A",
            "choice_group": "group1",
            "unit": "Unit I"
        },
        {
            "co_id": course1["co"],
            "number": "Q2",
            "max_marks": 15,
            "bloom": "k2",
            "text": "Simple question text for Q2",
            "section": "Section B",
            "choice_group": None,
            "unit": "Unit II"
        }
    ])
    assert batch_res.status_code == 200, batch_res.text
    questions = batch_res.json()
    assert len(questions) == 2
    
    q1_upd = next(q for q in questions if q["id"] == q1_id)
    assert q1_upd["number"] == "Q1_Updated"
    assert q1_upd["max_marks"] == 10
    assert q1_upd["bloom"] == "k4"
    assert q1_upd["text"] == "Detailed question text for Q1"
    assert q1_upd["section"] == "Section A"
    assert q1_upd["choice_group"] == "group1"
    assert q1_upd["unit"] == "Unit I"
    
    q2 = next(q for q in questions if q["id"] != q1_id)
    assert q2["number"] == "Q2"
    assert q2["max_marks"] == 15
    assert q2["bloom"] == "k2"
    assert q2["text"] == "Simple question text for Q2"
    assert q2["section"] == "Section B"
    assert q2["choice_group"] is None
    assert q2["unit"] == "Unit II"
    
    batch_res_2 = await client.post(f"/assessments/{aid}/questions/batch", json=[
        {
            "id": q2["id"],
            "co_id": course1["co"],
            "number": "Q2_only",
            "max_marks": 15,
            "bloom": "k2"
        }
    ])
    assert batch_res_2.status_code == 200
    questions_2 = batch_res_2.json()
    assert len(questions_2) == 1
    assert questions_2[0]["id"] == q2["id"]
    assert questions_2[0]["number"] == "Q2_only"

