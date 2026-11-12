async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def test_create_course_and_co(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    course = await client.post(f"/regulations/{reg}/courses", json={
        "code": "CS101", "title": "Prog I", "credits": 4,
        "part": "part_iii", "semester": 1})
    assert course.status_code == 201, course.text
    cid = course.json()["id"]
    co = await client.post(f"/courses/{cid}/cos",
                           json={"code": "CO1", "statement": "Write loops", "bloom": "k3"})
    assert co.status_code == 201, co.text
    assert co.json()["bloom"] == "k3"
    listing = await client.get(f"/courses/{cid}/cos")
    assert [c["code"] for c in listing.json()] == ["CO1"]


async def test_get_course_exposes_regulation(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid = (await client.post(f"/regulations/{reg}/courses", json={
        "code": "CS104", "title": "x", "credits": 3,
        "part": "part_iii", "semester": 1})).json()["id"]
    r = await client.get(f"/courses/{cid}")
    assert r.status_code == 200, r.text
    assert r.json()["regulation_id"] == reg


async def test_other_tenant_cannot_get_course(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid = (await client.post(f"/regulations/{reg}/courses", json={
        "code": "CS105", "title": "x", "credits": 3,
        "part": "part_iii", "semester": 1})).json()["id"]
    await _login(client, seed["iqac2"])
    r = await client.get(f"/courses/{cid}")
    assert r.status_code == 404


async def test_bad_bloom_rejected(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid = (await client.post(f"/regulations/{reg}/courses", json={
        "code": "CS102", "title": "x", "credits": 3,
        "part": "part_iii", "semester": 1})).json()["id"]
    r = await client.post(f"/courses/{cid}/cos",
                          json={"code": "CO1", "statement": "x", "bloom": "k9"})
    assert r.status_code == 422


async def test_other_tenant_cannot_add_course(client, seed, reg1):
    await _login(client, seed["iqac2"])
    r = await client.post(f"/regulations/{reg1['regulation']}/courses", json={
        "code": "X", "title": "x", "credits": 3, "part": "part_iii", "semester": 1})
    assert r.status_code == 404


async def test_faculty_can_create_co(client, seed, reg1, session_factory):
    # Seed a faculty user in college 1, then confirm they can add a CO.
    from app.enums import Role
    from app.models import User
    from app.security import hash_password
    async with session_factory() as s:
        s.add(User(email="fac@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"]))
        await s.commit()
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid = (await client.post(f"/regulations/{reg}/courses", json={
        "code": "CS103", "title": "x", "credits": 3,
        "part": "part_iii", "semester": 1})).json()["id"]
    await _login(client, "fac@alpha.edu")
    co = await client.post(f"/courses/{cid}/cos",
                           json={"code": "CO1", "statement": "x", "bloom": "k2"})
    assert co.status_code == 201, co.text


async def test_same_course_code_allowed_across_semesters_with_different_syllabus(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]

    r_sem1 = await client.post(
        f"/regulations/{reg}/courses",
        json={
            "code": "GE26101",
            "title": "Applied Mathematics",
            "credits": 4,
            "part": "part_iii",
            "semester": 1,
            "syllabus": "Unit I: Matrices; Unit II: Differential Calculus",
        },
    )
    assert r_sem1.status_code == 201, r_sem1.text
    assert r_sem1.json()["syllabus"] == "Unit I: Matrices; Unit II: Differential Calculus"

    # Same code + same regulation in Semester 3 with different inside topics MUST succeed
    r_sem3 = await client.post(
        f"/regulations/{reg}/courses",
        json={
            "code": "GE26101",
            "title": "Applied Mathematics",
            "credits": 4,
            "part": "part_iii",
            "semester": 3,
            "syllabus": "Unit I: Transforms & PDE; Unit II: Probability & Random Processes",
        },
    )
    assert r_sem3.status_code == 201, r_sem3.text
    assert r_sem3.json()["id"] != r_sem1.json()["id"]
    assert r_sem3.json()["semester"] == 3
    assert "Transforms" in r_sem3.json()["syllabus"]

    # Duplicate code + SAME semester must be rejected cleanly with 409 Conflict
    r_dup = await client.post(
        f"/regulations/{reg}/courses",
        json={
            "code": "GE26101",
            "title": "Duplicate",
            "credits": 4,
            "part": "part_iii",
            "semester": 1,
        },
    )
    assert r_dup.status_code == 409

    # PATCH updates syllabus topics on a specific semester offering without affecting the other
    r_patch = await client.patch(
        f"/courses/{r_sem3.json()['id']}",
        json={"syllabus": "Unit I: Fourier Transforms; Unit II: Queueing Theory"},
    )
    assert r_patch.status_code == 200, r_patch.text
    assert "Queueing Theory" in r_patch.json()["syllabus"]
    assert "Matrices" in (await client.get(f"/courses/{r_sem1.json()['id']}")).json()["syllabus"]
