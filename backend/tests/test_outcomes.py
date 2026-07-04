async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def test_create_and_list_po(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    r = await client.post(f"/regulations/{reg}/pos",
                          json={"code": "PO1", "statement": "Apply knowledge"})
    assert r.status_code == 201, r.text
    assert r.json()["code"] == "PO1"
    listing = await client.get(f"/regulations/{reg}/pos")
    assert [p["code"] for p in listing.json()] == ["PO1"]


async def test_peo_and_pso_create(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    assert (await client.post(f"/regulations/{reg}/peos",
            json={"code": "PEO1", "statement": "Careers"})).status_code == 201
    assert (await client.post(f"/regulations/{reg}/psos",
            json={"code": "PSO1", "statement": "Domain skill"})).status_code == 201


async def test_other_tenant_cannot_add_to_my_regulation(client, seed, reg1):
    # reg1 belongs to college 1; iqac2 (college 2) must not create under it.
    await _login(client, seed["iqac2"])
    r = await client.post(f"/regulations/{reg1['regulation']}/pos",
                          json={"code": "PO1", "statement": "x"})
    assert r.status_code == 404


async def test_super_admin_has_no_tenant_scope(client, seed, reg1):
    await _login(client, seed["admin"])
    r = await client.get(f"/regulations/{reg1['regulation']}/pos")
    assert r.status_code == 403
