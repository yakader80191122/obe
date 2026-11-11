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
    r = await client.post("/users", json={"email": "Dup@Alpha.edu", "password": "pw",
                                          "role": "faculty"})
    assert r.status_code == 409
    assert "Edit Details" in r.json()["detail"]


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


@pytest.mark.asyncio
async def test_faculty_profile_create_patch_and_preserve(client, seed):
    await login(client, "iqac@alpha.edu")
    dept_r = await client.post("/org/departments", json={"name": "Computer Science", "code": "CSE"})
    assert dept_r.status_code in (200, 201), dept_r.text
    dept_id = dept_r.json()["id"]

    res = await client.post(
        "/users",
        json={
            "email": "prof.meera@alpha.edu",
            "password": "pw",
            "role": "faculty",
            "full_name": "Dr. Meera Nair",
            "phone": "+91 9876543210",
            "employee_code": "FAC-101",
            "department_id": dept_id,
            "designation": "Associate Professor",
            "highest_qualification": "Ph.D (CSE)",
            "specialization": "Artificial Intelligence",
            "experience_years": 9.5,
            "date_of_joining": "2020-07-15",
            "phd_awarded": True,
            "net_set_qualified": True,
            "bed_ctet_qualified": False,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["full_name"] == "Dr. Meera Nair"
    assert data["phone"] == "+91 9876543210"
    assert data["employee_code"] == "FAC-101"
    assert data["department_id"] == dept_id
    assert data["department_name"] == "Computer Science"
    assert data["designation"] == "Associate Professor"
    assert data["highest_qualification"] == "Ph.D (CSE)"
    assert data["specialization"] == "Artificial Intelligence"
    assert data["experience_years"] == 9.5
    assert data["date_of_joining"] == "2020-07-15"
    assert data["phd_awarded"] is True
    assert data["net_set_qualified"] is True
    assert data["bed_ctet_qualified"] is False

    # Partial PATCH (suspend) must NOT wipe profile details or department
    susp = await client.patch(f"/users/{data['id']}", json={"is_active": False})
    assert susp.status_code == 200
    s_data = susp.json()
    assert s_data["is_active"] is False
    assert s_data["full_name"] == "Dr. Meera Nair"
    assert s_data["phone"] == "+91 9876543210"
    assert s_data["department_id"] == dept_id
    assert s_data["phd_awarded"] is True

    # Edit profile details
    upd = await client.patch(
        f"/users/{data['id']}",
        json={
            "phone": "+91 9123456789",
            "designation": "Professor & HOD",
            "experience_years": 11.0,
        },
    )
    assert upd.status_code == 200
    u_data = upd.json()
    assert u_data["phone"] == "+91 9123456789"
    assert u_data["designation"] == "Professor & HOD"
    assert u_data["experience_years"] == 11.0
    assert u_data["highest_qualification"] == "Ph.D (CSE)"

    # Verify list_users returns department_name and fields
    lst = await client.get("/users")
    assert lst.status_code == 200
    matched = [u for u in lst.json() if u["id"] == data["id"]]
    assert len(matched) == 1
    assert matched[0]["phone"] == "+91 9123456789"
    assert matched[0]["department_name"] == "Computer Science"


@pytest.mark.asyncio
async def test_faculty_profile_hydrates_and_syncs_hr_employee(client, seed, session_factory):
    from sqlalchemy import select
    from app.enums import Role
    from app.models import User
    from app.models.hr import EmployeeProfile
    from app.security import hash_password

    async with session_factory() as s:
        u = User(
            email="hrlinked@alpha.edu",
            password_hash=hash_password("pw"),
            role=Role.FACULTY,
            college_id=seed["c1"],
        )
        s.add(u)
        await s.flush()
        emp = EmployeeProfile(
            tenant_id=seed["c1"],
            user_id=u.id,
            employee_code="EMP-88",
            full_name="Prof. Arvind Rao",
            phone="+91 9000011111",
            designation="Assistant Professor",
            highest_qualification="M.Tech",
            specialization="VLSI Design",
            experience_years=4.5,
            net_set_qualified=True,
        )
        s.add(emp)
        await s.commit()
        user_id = u.id

    await login(client, "iqac@alpha.edu")
    lst = await client.get("/users")
    assert lst.status_code == 200
    row = next(r for r in lst.json() if r["id"] == user_id)
    assert row["full_name"] == "Prof. Arvind Rao"
    assert row["phone"] == "+91 9000011111"
    assert row["highest_qualification"] == "M.Tech"
    assert row["specialization"] == "VLSI Design"
    assert row["net_set_qualified"] is True

    # Editing via PATCH /users syncs back into EmployeeProfile
    patch_r = await client.patch(
        f"/users/{user_id}",
        json={"phone": "+91 9999988888", "highest_qualification": "Ph.D", "phd_awarded": True},
    )
    assert patch_r.status_code == 200
    async with session_factory() as s:
        emp_db = (
            await s.execute(select(EmployeeProfile).where(EmployeeProfile.user_id == user_id))
        ).scalar_one()
        assert emp_db.phone == "+91 9999988888"
        assert emp_db.highest_qualification == "Ph.D"
        assert emp_db.phd_awarded is True
