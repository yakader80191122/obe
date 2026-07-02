async def test_department_create_is_tenant_scoped(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    resp = await client.post("/org/departments", json={"name": "CS", "code": "CS"})
    assert resp.status_code == 201, resp.text
    listing = await client.get("/org/departments")
    assert [d["code"] for d in listing.json()] == ["CS"]


async def test_program_and_regulation_flow(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    dep = (await client.post("/org/departments", json={"name": "CS", "code": "CS"})).json()
    prog = (await client.post("/org/programs",
            json={"department_id": dep["id"], "name": "B.Sc CS"})).json()
    reg = await client.post("/org/regulations",
            json={"program_id": prog["id"], "code": "RCS2024", "year": 2024})
    assert reg.status_code == 201
    assert reg.json()["year"] == 2024


async def test_program_rejects_foreign_department(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    dep = (await client.post("/org/departments", json={"name": "CS", "code": "CS"})).json()

    await client.post("/auth/login", json={"email": seed["iqac2"], "password": "pw"})
    resp = await client.post("/org/programs",
            json={"department_id": dep["id"], "name": "B.Sc CS"})
    assert resp.status_code == 404, resp.text


async def test_regulation_rejects_foreign_program(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    dep = (await client.post("/org/departments", json={"name": "CS", "code": "CS"})).json()
    prog = (await client.post("/org/programs",
            json={"department_id": dep["id"], "name": "B.Sc CS"})).json()

    await client.post("/auth/login", json={"email": seed["iqac2"], "password": "pw"})
    resp = await client.post("/org/regulations",
            json={"program_id": prog["id"], "code": "RCS2024", "year": 2024})
    assert resp.status_code == 404, resp.text
