import pytest
from app.enums import Role
from app.models import (
    CO, Assessment, College, Course, Department, Enrollment, Mark, Program, Question, Regulation, Student, User,
)
from app.security import hash_password


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


@pytest.mark.asyncio
async def test_multi_tenant_zero_data_leakage(client, seed, session_factory):
    """Verify complete database isolation between College 1 (Alpha) and College 2 (Beta)."""
    # 1. Login as College 1 IQAC and create Org Hierarchy + Course + Mark
    await _login(client, seed["iqac1"])

    dept1 = (await client.post("/org/departments", json={"name": "CompSci", "code": "CS1"})).json()["id"]
    prog1 = (await client.post("/org/programs", json={"name": "B.Sc CS", "department_id": dept1})).json()["id"]
    reg1 = (await client.post("/org/regulations", json={"program_id": prog1, "code": "R2024", "year": 2024})).json()["id"]
    course1 = (await client.post(f"/regulations/{reg1}/courses", json={"code": "CS101", "title": "Prog", "credits": 3, "part": "part_iii", "semester": 1})).json()["id"]
    co1 = (await client.post(f"/courses/{course1}/cos", json={"code": "CO1", "statement": "Basics", "bloom": "k3"})).json()["id"]
    stud1 = (await client.post(f"/regulations/{reg1}/students", json={"roll_no": "101", "name": "Alice"})).json()["id"]
    await client.post(f"/courses/{course1}/enrollments", json={"student_id": stud1, "term": "2024-ODD"})
    ass1 = (await client.post(f"/courses/{course1}/assessments", json={"kind": "internal_test", "name": "T1", "term": "2024-ODD"})).json()["id"]
    q1 = (await client.post(f"/assessments/{ass1}/questions", json={"co_id": co1, "number": "1", "max_marks": 10, "bloom": "k3"})).json()["id"]
    await client.post(f"/assessments/{ass1}/marks", json={"items": [{"question_id": q1, "student_id": stud1, "marks": 8}]})

    # 2. Login as College 2 IQAC (Beta College) and attempt IDOR cross-tenant access to College 1's resources
    await _login(client, seed["iqac2"])

    # Attempt cross-tenant reads -> Must be 404 / empty list
    assert (await client.get(f"/courses/{course1}")).status_code == 404
    assert (await client.get(f"/assessments/{ass1}/marks")).status_code == 404
    assert (await client.get(f"/courses/{course1}/attainment")).status_code == 404
    assert (await client.get(f"/regulations/{reg1}/pos")).status_code == 200 and len((await client.get(f"/regulations/{reg1}/pos")).json()) == 0

    # Attempt cross-tenant writes -> Must be 404
    assert (await client.post(f"/courses/{course1}/assessments", json={"kind": "assignment", "name": "Hacked", "term": "2024-ODD"})).status_code == 404
    assert (await client.post(f"/assessments/{ass1}/marks", json={"items": [{"question_id": q1, "student_id": stud1, "marks": 10}]})).status_code == 404
    assert (await client.post(f"/courses/{course1}/cos", json={"code": "CO99", "statement": "Evil", "bloom": "k1"})).status_code == 404


@pytest.mark.asyncio
async def test_public_self_service_signup_isolation(client):
    """Verify public self-service signup provisions isolated tenant with zero leakage."""
    r_signup = await client.post("/colleges/signup", json={
        "name": "Zenith Institute of Technology",
        "code": "ZIT",
        "admin_email": "iqac@zit.edu",
        "admin_password": "SecurePassword123!",
        "plan": "growth",
    })
    assert r_signup.status_code == 201, r_signup.text
    signup_data = r_signup.json()
    assert signup_data["college_code"] == "ZIT"

    # Login as newly registered IQAC Admin
    await client.post("/auth/login", json={"email": "iqac@zit.edu", "password": "SecurePassword123!"})
    r_me = await client.get("/auth/me")
    assert r_me.status_code == 200
    assert r_me.json()["role"] == "iqac"
    assert r_me.json()["college_id"] == signup_data["college_id"]
