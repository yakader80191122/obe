async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _setup(client, reg, course_id, co_id):
    """One enrolled student + one assessment with one 5-mark question. Returns ids."""
    sid = (await client.post(f"/regulations/{reg}/students",
           json={"roll_no": "22CS001", "name": "Asha"})).json()["id"]
    await client.post(f"/courses/{course_id}/enrollments",
                      json={"student_id": sid, "term": "2024-ODD"})
    aid = (await client.post(f"/courses/{course_id}/assessments",
           json={"kind": "internal_test", "name": "CT1", "term": "2024-ODD"})).json()["id"]
    qid = (await client.post(f"/assessments/{aid}/questions",
           json={"co_id": co_id, "number": "1", "max_marks": 5, "bloom": "k3"})).json()["id"]
    return sid, aid, qid


async def test_upsert_and_grid(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    r = await client.post(f"/assessments/{aid}/marks",
                          json={"items": [{"question_id": qid, "student_id": sid, "marks": 4}]})
    assert r.status_code == 200, r.text
    assert r.json()["upserted"] == 1
    # upsert again → same row updated
    await client.post(f"/assessments/{aid}/marks",
                      json={"items": [{"question_id": qid, "student_id": sid, "marks": 5}]})
    grid = (await client.get(f"/assessments/{aid}/marks")).json()
    assert [q["number"] for q in grid["questions"]] == ["1"]
    assert [s["roll_no"] for s in grid["students"]] == ["22CS001"]
    assert grid["marks"] == [{"question_id": qid, "student_id": sid, "marks": 5}]


async def test_marks_over_max_rejected(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    r = await client.post(f"/assessments/{aid}/marks",
                          json={"items": [{"question_id": qid, "student_id": sid, "marks": 6}]})
    assert r.status_code == 422


async def test_marks_for_unenrolled_student_rejected(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    other = (await client.post(f"/regulations/{reg1['regulation']}/students",
             json={"roll_no": "22CS002", "name": "Ravi"})).json()["id"]  # not enrolled
    r = await client.post(f"/assessments/{aid}/marks",
                          json={"items": [{"question_id": qid, "student_id": other, "marks": 3}]})
    assert r.status_code == 404


async def test_question_from_other_assessment_rejected(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    aid2 = (await client.post(f"/courses/{course1['course']}/assessments",
            json={"kind": "assignment", "name": "A1", "term": "2024-ODD"})).json()["id"]
    # qid belongs to aid, not aid2 → 404
    r = await client.post(f"/assessments/{aid2}/marks",
                          json={"items": [{"question_id": qid, "student_id": sid, "marks": 1}]})
    assert r.status_code == 404


async def test_other_tenant_cannot_touch_marks(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    await _login(client, seed["iqac2"])
    assert (await client.get(f"/assessments/{aid}/marks")).status_code == 404
    r = await client.post(f"/assessments/{aid}/marks",
                          json={"items": [{"question_id": qid, "student_id": sid, "marks": 1}]})
    assert r.status_code == 404


async def test_unassigned_faculty_rejected(client, seed, reg1, course1, session_factory):
    from app.enums import Role
    from app.models import User, CourseAssignment
    from app.security import hash_password
    async with session_factory() as s:
        fac = User(email="fac_marks@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"])
        s.add(fac)
        await s.commit()
        await s.refresh(fac)
        fac_id = fac.id

    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])

    # Login as unassigned faculty in tenant 1
    await _login(client, "fac_marks@alpha.edu")
    r_get = await client.get(f"/assessments/{aid}/marks")
    assert r_get.status_code == 403
    r_post = await client.post(f"/assessments/{aid}/marks",
                           json={"items": [{"question_id": qid, "student_id": sid, "marks": 4}]})
    assert r_post.status_code == 403

    # Assign faculty to course via session_factory
    async with session_factory() as s:
        s.add(CourseAssignment(user_id=fac_id, course_id=course1["course"], tenant_id=seed["c1"]))
        await s.commit()

    # Faculty now succeeds
    await _login(client, "fac_marks@alpha.edu")
    r_get_ok = await client.get(f"/assessments/{aid}/marks")
    assert r_get_ok.status_code == 200


