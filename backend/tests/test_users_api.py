import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_super_admin_bootstraps_iqac(client, seed):
    await login(client, "admin@obe.io")
    r = await client.post(f"/colleges/{seed['c1']}/admin",
                          json={"email": "newiqac@alpha.edu", "password": "pw"})
    assert r.status_code == 201, r.text
    assert r.json()["role"] == "iqac" and r.json()["college_id"] == seed["c1"]
    # that IQAC can log in
    assert (await client.post("/auth/login",
            json={"email": "newiqac@alpha.edu", "password": "pw"})).status_code == 200


@pytest.mark.asyncio
async def test_bootstrap_requires_super_admin(client, seed):
    await login(client, "iqac@alpha.edu")
    r = await client.post(f"/colleges/{seed['c1']}/admin",
                          json={"email": "x@alpha.edu", "password": "pw"})
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_iqac_creates_faculty_but_not_iqac(client, seed):
    await login(client, "iqac@alpha.edu")
    ok = await client.post("/users", json={"email": "fac@alpha.edu", "password": "pw",
                                           "role": "faculty"})
    assert ok.status_code == 201 and ok.json()["college_id"] == seed["c1"]
    bad = await client.post("/users", json={"email": "i2@alpha.edu", "password": "pw",
                                            "role": "iqac"})
    assert bad.status_code == 403


@pytest.mark.asyncio
async def test_create_ignores_body_college_id(client, seed):
    await login(client, "iqac@alpha.edu")
    r = await client.post("/users", json={"email": "f2@alpha.edu", "password": "pw",
                                          "role": "faculty", "college_id": seed["c2"]})
    assert r.status_code == 201 and r.json()["college_id"] == seed["c1"]  # forced to tenant


@pytest.mark.asyncio
async def test_faculty_cannot_create(client, seed, session_factory):
    from app.enums import Role
    from app.models import User
    from app.security import hash_password
    async with session_factory() as s:
        s.add(User(email="f@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"]))
        await s.commit()
    await login(client, "f@alpha.edu")
    r = await client.post("/users", json={"email": "z@alpha.edu", "password": "pw",
                                          "role": "faculty"})
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_duplicate_email_409(client, seed):
    await login(client, "iqac@alpha.edu")
    await client.post("/users", json={"email": "dup@alpha.edu", "password": "pw",
                                      "role": "faculty"})
    r = await client.post("/users", json={"email": "dup@alpha.edu", "password": "pw",
                                          "role": "faculty"})
    assert r.status_code == 409


@pytest.mark.asyncio
async def test_patch_deactivate_and_cannot_deactivate_self(client, seed, session_factory):
    await login(client, "iqac@alpha.edu")
    created = (await client.post("/users", json={"email": "d@alpha.edu", "password": "pw",
                                                 "role": "faculty"})).json()
    r = await client.patch(f"/users/{created['id']}", json={"is_active": False})
    assert r.status_code == 200 and r.json()["is_active"] is False
    # self-deactivation blocked
    me = (await client.get("/auth/me")).json()
    self_r = await client.patch(f"/users/{me['id']}", json={"is_active": False})
    assert self_r.status_code == 422


@pytest.mark.asyncio
async def test_list_users_tenant_scoped(client, seed):
    await login(client, "iqac@beta.edu")
    r = await client.get("/users")
    assert r.status_code == 200
    assert all(u["college_id"] == seed["c2"] for u in r.json())
