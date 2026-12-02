import pytest

from app.config import get_settings


@pytest.mark.asyncio
async def test_public_demo_lead_capture_and_super_admin_triage(client, seed):
    # Public user can submit a demo request without signing in
    res = await client.post(
        "/colleges/demo-request",
        json={
            "institution_name": "Sunrise Public Academy",
            "contact_name": "Dr. Kavita Rao",
            "email": "principal@sunrise.edu",
            "phone": "+91 9876543210",
            "institution_type": "SCHOOL_K12",
            "student_count_band": "1,000 - 3,000 students",
            "message": "Interested in CBSE timetable and parent portal.",
        },
    )
    assert res.status_code == 201, res.text
    lead_id = res.json()["id"]
    assert res.json()["status"] == "NEW"

    # College IQAC user must be forbidden from listing SaaS demo leads
    iqac_login = await client.post("/auth/login", json={"email": "iqac@alpha.edu", "password": "pw"})
    assert iqac_login.status_code == 200
    iqac_headers = {"Authorization": f"Bearer {iqac_login.json()['access_token']}"}
    forbidden = await client.get("/colleges/demo-leads", headers=iqac_headers)
    assert forbidden.status_code == 403

    # Super Admin can view and triage the demo lead
    admin_login = await client.post("/auth/login", json={"email": "admin@obe.io", "password": "pw"})
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    listed = await client.get("/colleges/demo-leads", headers=admin_headers)
    assert listed.status_code == 200
    assert any(
        item["id"] == lead_id and item["institution_name"] == "Sunrise Public Academy"
        for item in listed.json()
    )

    patched = await client.patch(
        f"/colleges/demo-leads/{lead_id}",
        json={"status": "CONTACTED"},
        headers=admin_headers,
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "CONTACTED"


@pytest.mark.asyncio
async def test_self_service_signup_applies_institution_type(client, seed):
    res = await client.post(
        "/colleges/signup",
        json={
            "name": "Greenfield International School",
            "code": "GFIS",
            "admin_email": "director@gfis.edu",
            "admin_password": "secret123",
            "plan": "growth",
            "institution_type": "SCHOOL_K12",
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["institution_type"] == "SCHOOL_K12"

    login = await client.post("/auth/login", json={"email": "director@gfis.edu", "password": "secret123"})
    assert login.status_code == 200
    assert login.json()["institution_config"]["institution_type"] == "SCHOOL_K12"


@pytest.mark.asyncio
async def test_forgot_and_reset_password_single_use_flow(client, seed, monkeypatch):
    # Unknown email returns generic 200 without leaking existence or token
    unknown = await client.post("/auth/forgot-password", json={"email": "missing@example.com"})
    assert unknown.status_code == 200
    assert "dev_reset_token" not in unknown.json()

    # In production mode, dev_reset_token must never be exposed
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("SESSION_SECRET", "prod-test-secret-value")
    monkeypatch.setenv("SUPER_ADMIN_PASSWORD", "prod-test-admin")
    get_settings.cache_clear()
    prod_forgot = await client.post("/auth/forgot-password", json={"email": "iqac@alpha.edu"})
    assert prod_forgot.status_code == 200
    assert "dev_reset_token" not in prod_forgot.json()

    # In dev mode, dev_reset_token is returned so local recovery can be verified end-to-end
    monkeypatch.setenv("ENVIRONMENT", "dev")
    get_settings.cache_clear()
    try:
        forgot = await client.post("/auth/forgot-password", json={"email": "iqac@alpha.edu"})
        assert forgot.status_code == 200
        token = forgot.json().get("dev_reset_token")
        assert token

        reset = await client.post(
            "/auth/reset-password",
            json={"token": token, "new_password": "newpass999"},
        )
        assert reset.status_code == 200

        # Token cannot be reused
        reused = await client.post(
            "/auth/reset-password",
            json={"token": token, "new_password": "another999"},
        )
        assert reused.status_code == 400

        # Old password fails, new password succeeds
        old_login = await client.post("/auth/login", json={"email": "iqac@alpha.edu", "password": "pw"})
        assert old_login.status_code == 401
        new_login = await client.post("/auth/login", json={"email": "iqac@alpha.edu", "password": "newpass999"})
        assert new_login.status_code == 200
    finally:
        monkeypatch.delenv("ENVIRONMENT", raising=False)
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_bulk_provision_student_logins_creates_and_links_idempotently(client, seed):
    # Sign up a fresh institution so it has its own regulation + students
    signup = await client.post(
        "/colleges/signup",
        json={
            "name": "Riverview Institute",
            "code": "RVI",
            "admin_email": "iqac@rvi.edu",
            "admin_password": "password123",
            "plan": "growth",
            "institution_type": "ENGINEERING_TECH",
        },
    )
    assert signup.status_code == 201
    login = await client.post("/auth/login", json={"email": "iqac@rvi.edu", "password": "password123"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    dept = await client.post("/org/departments", json={"code": "CSE", "name": "Computer Science"}, headers=headers)
    assert dept.status_code == 201, dept.text
    prog = await client.post(
        "/org/programs",
        json={"department_id": dept.json()["id"], "name": "B.E. CSE", "level": "UG", "degree": "B.E."},
        headers=headers,
    )
    assert prog.status_code == 201, prog.text
    reg = await client.post(
        "/org/regulations",
        json={"program_id": prog.json()["id"], "code": "R2026", "year": 2026},
        headers=headers,
    )
    assert reg.status_code == 201, reg.text
    reg_id = reg.json()["id"]

    # Student 1 has explicit student email; Student 2 has no email yet
    s1 = await client.post(
        f"/regulations/{reg_id}/students",
        json={"roll_no": "26CS01", "name": "Ananya Roy", "email": "ananya@rvi.edu"},
        headers=headers,
    )
    s2 = await client.post(
        f"/regulations/{reg_id}/students",
        json={"roll_no": "26CS02", "name": "Karthik Nair"},
        headers=headers,
    )
    assert s1.status_code == 201 and s2.status_code == 201

    prov = await client.post(
        "/students/provision-logins",
        json={"default_password": "stuPass123"},
        headers=headers,
    )
    assert prov.status_code == 200, prov.text
    pdata = prov.json()
    assert pdata["created"] == 2
    assert pdata["already_provisioned"] == 0
    emails = {c["roll_no"]: c["email"] for c in pdata["credentials"]}
    assert emails["26CS01"] == "ananya@rvi.edu"
    assert emails["26CS02"] == "26cs02@rvi.edu"

    # Re-running is idempotent
    prov2 = await client.post(
        "/students/provision-logins",
        json={"default_password": "stuPass123"},
        headers=headers,
    )
    assert prov2.status_code == 200
    assert prov2.json()["created"] == 0
    assert prov2.json()["already_provisioned"] == 2

    # Provisioned student logs in directly with their student email
    stu_login = await client.post("/auth/login", json={"email": "ananya@rvi.edu", "password": "stuPass123"})
    assert stu_login.status_code == 200, stu_login.text
    stu_data = stu_login.json()
    assert stu_data["portal_scope"] == "STUDENT"
    assert stu_data["effective_role_label"] == "Student Portal"
    assert stu_data["linked_student_id"] == s1.json()["id"]

