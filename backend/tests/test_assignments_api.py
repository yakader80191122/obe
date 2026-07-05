import pytest

from app.enums import CoursePart, Role
from app.models import Course, User
from app.security import hash_password
from tests.conftest import login


async def _course_and_faculty(session_factory, reg):
    tid = reg["tenant"]
    async with session_factory() as s:
        c = Course(regulation_id=reg["regulation"], code="CS1", title="x", credits=4,
                   part=CoursePart.PART_III, semester=1, tenant_id=tid)
        fac = User(email="fac@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=tid)
        hod = User(email="hoduser@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.HOD, college_id=tid)
        s.add_all([c, fac, hod])
        await s.commit()
        return c.id, fac.id, hod.id


@pytest.mark.asyncio
async def test_assign_and_list_and_delete(client, reg1, session_factory):
    cid, fid, _ = await _course_and_faculty(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    r = await client.post(f"/courses/{cid}/faculty", json={"user_id": fid})
    assert r.status_code == 201, r.text
    lst = await client.get(f"/courses/{cid}/faculty")
    assert any(a["user_id"] == fid and a["email"] == "fac@alpha.edu" for a in lst.json())
    d = await client.delete(f"/courses/{cid}/faculty/{fid}")
    assert d.status_code == 204
    assert (await client.get(f"/courses/{cid}/faculty")).json() == []


@pytest.mark.asyncio
async def test_assign_non_faculty_422(client, reg1, session_factory):
    cid, _, hodid = await _course_and_faculty(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    r = await client.post(f"/courses/{cid}/faculty", json={"user_id": hodid})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_assign_cross_tenant_404(client, reg1, session_factory, seed):
    cid, fid, _ = await _course_and_faculty(session_factory, reg1)
    await login(client, "iqac@beta.edu")
    r = await client.post(f"/courses/{cid}/faculty", json={"user_id": fid})
    assert r.status_code == 404
