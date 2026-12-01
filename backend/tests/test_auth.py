async def test_login_sets_cookie_and_me_returns_user(client, seed):
    resp = await client.post("/auth/login",
                             json={"email": seed["iqac1"], "password": "pw"})
    assert resp.status_code == 200
    assert resp.json()["role"] == "iqac"
    me = await client.get("/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == seed["iqac1"]

async def test_login_bad_password_401(client, seed):
    resp = await client.post("/auth/login",
                             json={"email": seed["iqac1"], "password": "wrong"})
    assert resp.status_code == 401

async def test_me_without_cookie_401(client, seed):
    resp = await client.get("/auth/me")
    assert resp.status_code == 401

async def test_tampered_cookie_rejected(client, seed):
    client.cookies.set("obe_session", "not-a-valid-token")
    resp = await client.get("/auth/me")
    assert resp.status_code == 401


async def test_bearer_token_fallback_works_without_cookie(client, seed):
    resp = await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    assert resp.status_code == 200
    token = resp.json().get("access_token")
    assert token

    client.cookies.clear()
    me = await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == seed["iqac1"]
