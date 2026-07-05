import pytest
from sqlalchemy import select

from app.enums import Role
from app.models import User
from app.security import hash_password
from tests.conftest import login


@pytest.mark.asyncio
async def test_inactive_user_cannot_use_session(client, session_factory, seed):
    async with session_factory() as s:
        s.add(User(email="ghost@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.IQAC, college_id=seed["c1"], is_active=True))
        await s.commit()
    await login(client, "ghost@alpha.edu")           # active -> works
    assert (await client.get("/auth/me")).status_code == 200
    async with session_factory() as s:
        u = (await s.execute(
            select(User).where(User.email == "ghost@alpha.edu")
        )).scalar_one()
        u.is_active = False
        await s.commit()
    # existing session cookie now rejected
    assert (await client.get("/auth/me")).status_code == 401


@pytest.mark.asyncio
async def test_inactive_user_cannot_log_in(client, session_factory, seed):
    async with session_factory() as s:
        s.add(User(email="disabled@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"], is_active=False))
        await s.commit()
    # correct password, but the account is deactivated -> 401 (no fresh session issued)
    r = await client.post("/auth/login",
                          json={"email": "disabled@alpha.edu", "password": "pw"})
    assert r.status_code == 401
