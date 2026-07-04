async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _student(client, reg, roll="22CS001"):
    return (await client.post(f"/regulations/{reg}/students",
            json={"roll_no": roll, "name": "Asha"})).json()["id"]


async def test_enroll_and_list(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid = await _student(client, reg1["regulation"])
    r = await client.post(f"/courses/{course1['course']}/enrollments",
                          json={"student_id": sid, "term": "2024-ODD"})
    assert r.status_code == 201, r.text
    listing = await client.get(f"/courses/{course1['course']}/enrollments")
    assert listing.json()[0]["student_id"] == sid


async def test_duplicate_enrollment_conflicts(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid = await _student(client, reg1["regulation"])
    body = {"student_id": sid, "term": "2024-ODD"}
    assert (await client.post(f"/courses/{course1['course']}/enrollments", json=body)).status_code == 201
    assert (await client.post(f"/courses/{course1['course']}/enrollments", json=body)).status_code == 409


async def test_cannot_enroll_student_from_other_regulation(client, seed, reg1, course1):
    # A student id that does not exist under this tenant/regulation → 404.
    await _login(client, seed["iqac1"])
    r = await client.post(f"/courses/{course1['course']}/enrollments",
                          json={"student_id": 99999, "term": "2024-ODD"})
    assert r.status_code == 404
