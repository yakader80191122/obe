import pytest
from fastapi import HTTPException

from app.enums import Role
from app.models import User
from app.tenancy import get_tenant_id, require_roles  # noqa: F401  (import guard)


async def test_super_admin_blocked_from_tenant_scope(client, seed):
    await client.post("/auth/login", json={"email": seed["admin"], "password": "pw"})
    # /org/departments is a tenant-scoped route (Task 6). Super admin must be 403 here.
    resp = await client.get("/org/departments")
    assert resp.status_code == 403


async def test_iqac_gets_own_college_scope(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    resp = await client.get("/org/departments")
    assert resp.status_code == 200  # empty list, but scoped to c1


def test_get_tenant_id_returns_college_id():
    user = User(id=1, email="a@b.c", password_hash="x", role=Role.IQAC, college_id=7)
    assert get_tenant_id(user) == 7


def test_get_tenant_id_blocks_super_admin():
    admin = User(id=1, email="a@b.c", password_hash="x",
                 role=Role.SUPER_ADMIN, college_id=None)
    with pytest.raises(HTTPException) as exc:
        get_tenant_id(admin)
    assert exc.value.status_code == 403


async def test_college_a_cannot_see_college_b_departments(client, seed):
    # iqac1 (college A) creates a department
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    await client.post("/org/departments", json={"name": "A-Dept", "code": "AD"})
    # iqac2 (college B) logs in and must NOT see it
    await client.post("/auth/login", json={"email": seed["iqac2"], "password": "pw"})
    listing = await client.get("/org/departments")
    assert listing.status_code == 200
    assert all(d["code"] != "AD" for d in listing.json())
