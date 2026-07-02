async def test_super_admin_can_create_and_list_colleges(client, seed):
    await client.post("/auth/login", json={"email": seed["admin"], "password": "pw"})
    resp = await client.post("/colleges", json={"name": "Gamma", "code": "GAMMA"})
    assert resp.status_code == 201, resp.text
    assert resp.json()["code"] == "GAMMA"
    listing = await client.get("/colleges")
    codes = {c["code"] for c in listing.json()}
    assert {"ALPHA", "BETA", "GAMMA"} <= codes


async def test_non_super_admin_cannot_create_college(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    resp = await client.post("/colleges", json={"name": "X", "code": "X"})
    assert resp.status_code == 403
