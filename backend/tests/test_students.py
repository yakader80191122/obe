async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def test_create_and_list_student(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    r = await client.post(f"/regulations/{reg}/students",
                          json={"roll_no": "22CS001", "name": "Asha"})
    assert r.status_code == 201, r.text
    assert r.json()["roll_no"] == "22CS001"
    listing = await client.get(f"/regulations/{reg}/students")
    assert [s["roll_no"] for s in listing.json()] == ["22CS001"]


async def test_other_tenant_cannot_add_student(client, seed, reg1):
    await _login(client, seed["iqac2"])
    r = await client.post(f"/regulations/{reg1['regulation']}/students",
                          json={"roll_no": "X", "name": "Y"})
    assert r.status_code == 404
