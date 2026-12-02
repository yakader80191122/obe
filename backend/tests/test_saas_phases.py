import json
import pytest


@pytest.mark.asyncio
async def test_phase2_saas_plans_analytics_and_checkout(client, seed):
    # Public plans endpoint auto-seeds 3 baseline plans
    plans_res = await client.get("/saas/plans")
    assert plans_res.status_code == 200
    codes = {p["code"] for p in plans_res.json()}
    assert {"starter", "growth", "enterprise"}.issubset(codes)

    # Regular IQAC user cannot create platform plans or view platform MRR
    iqac_login = await client.post("/auth/login", json={"email": "iqac@alpha.edu", "password": "pw"})
    assert iqac_login.status_code == 200
    iqac_headers = {"Authorization": f"Bearer {iqac_login.json()['access_token']}"}
    assert (
        await client.post(
            "/saas/plans",
            json={"name": "Rogue Plan", "price_inr_monthly": 999},
            headers=iqac_headers,
        )
    ).status_code == 403
    assert (await client.get("/saas/analytics", headers=iqac_headers)).status_code == 403

    # Super Admin creates custom tier and updates pricing
    admin_login = await client.post("/auth/login", json={"email": "admin@obe.io", "password": "pw"})
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    created_plan = await client.post(
        "/saas/plans",
        json={
            "name": "University Apex",
            "price_inr_monthly": 120000,
            "max_departments": 80,
            "max_students": 20000,
            "department_limit_label": "Up to 80 Depts",
        },
        headers=admin_headers,
    )
    assert created_plan.status_code == 201, created_plan.text
    plan_id = created_plan.json()["id"]
    assert created_plan.json()["code"] == "university_apex"

    updated_plan = await client.put(
        f"/saas/plans/{plan_id}",
        json={"price_inr_monthly": 115000},
        headers=admin_headers,
    )
    assert updated_plan.status_code == 200
    assert updated_plan.json()["price_inr_monthly"] == 115000

    # Self-service checkout by Alpha IQAC admin activates paid subscription & generates 18% GST invoice
    client.cookies.clear()
    my_sub = await client.get("/saas/my-subscription", headers=iqac_headers)
    assert my_sub.status_code == 200
    assert my_sub.json()["status"] == "TRIAL"

    checkout = await client.post(
        "/saas/my-subscription/checkout",
        json={"plan_code": "university_apex", "billing_cycle": "MONTHLY"},
        headers=iqac_headers,
    )
    assert checkout.status_code == 200, checkout.text
    cdata = checkout.json()
    assert cdata["status"] == "ACTIVE"
    assert cdata["plan"]["code"] == "university_apex"
    assert cdata["invoice"]["subtotal_inr"] == 115000
    assert cdata["invoice"]["gst_inr"] == round(115000 * 0.18)
    assert cdata["invoice"]["invoice_number"].startswith("CP-INV-")

    # Super Admin analytics reflects real DB MRR >= 115000
    client.cookies.clear()
    analytics = await client.get("/saas/analytics", headers=admin_headers)
    assert analytics.status_code == 200
    adata = analytics.json()
    assert adata["active_paid_count"] >= 1
    assert adata["mrr_inr"] >= 115000
    assert adata["arr_inr"] == adata["mrr_inr"] * 12
    assert any(inv["invoice_number"] == cdata["invoice"]["invoice_number"] for inv in adata["recent_invoices"])

    # Super Admin can suspend/reactivate a tenant in DB
    patched = await client.patch(
        f"/saas/tenants/{seed['c2']}/subscription",
        json={"plan_code": "enterprise", "status": "SUSPENDED"},
        headers=admin_headers,
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "SUSPENDED"
    assert patched.json()["plan_code"] == "enterprise"


@pytest.mark.asyncio
async def test_phase3_audit_notifications_and_whitelabel_branding(client, seed):
    # Failed login writes SECURITY audit event
    bad = await client.post("/auth/login", json={"email": "iqac@alpha.edu", "password": "wrong"})
    assert bad.status_code == 401

    # Forgot password creates notification outbox record cleanly
    forgot = await client.post("/auth/forgot-password", json={"email": "iqac@alpha.edu"})
    assert forgot.status_code == 200

    # Public branding lookup by code and subdomain host
    col_brand = await client.get("/colleges/branding?code=ALPHA")
    assert col_brand.status_code == 200
    assert col_brand.json()["matched"] is True
    assert col_brand.json()["brand_name"] == "Alpha College"

    sub_brand = await client.get("/colleges/branding?host=beta.campuspulse360.com")
    assert sub_brand.status_code == 200
    assert sub_brand.json()["matched"] is True
    assert sub_brand.json()["code"] == "BETA"

    # Platform audit logs require Super Admin
    iqac_login = await client.post("/auth/login", json={"email": "iqac@alpha.edu", "password": "pw"})
    iqac_headers = {"Authorization": f"Bearer {iqac_login.json()['access_token']}"}
    assert (await client.get("/saas/audit-logs", headers=iqac_headers)).status_code == 403

    # Tenant audit logs show tenant-scoped activity
    client.cookies.clear()
    tenant_logs = await client.get("/saas/tenant-audit-logs", headers=iqac_headers)
    assert tenant_logs.status_code == 200
    actions = {item["action"] for item in tenant_logs.json()}
    assert "LOGIN_FAILED" in actions
    assert "LOGIN_SUCCESS" in actions

    # Super Admin inspects platform audit trail & triggers test notification
    admin_login = await client.post("/auth/login", json={"email": "admin@obe.io", "password": "pw"})
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    client.cookies.clear()
    plat_logs = await client.get("/saas/audit-logs?severity=SECURITY", headers=admin_headers)
    assert plat_logs.status_code == 200
    assert any(l["action"] == "LOGIN_FAILED" for l in plat_logs.json())

    test_notif = await client.post(
        "/saas/notifications/test",
        json={"recipient": "dean@alpha.edu", "subject": "Go-Live Check"},
        headers=admin_headers,
    )
    assert test_notif.status_code == 201
    assert test_notif.json()["delivery_status"] in {"LOGGED", "SENT", "FAILED"}

    outbox = await client.get("/saas/notifications", headers=admin_headers)
    assert outbox.status_code == 200
    assert any(n["recipient"] == "dean@alpha.edu" for n in outbox.json())


@pytest.mark.asyncio
async def test_phase4_backups_onboarding_and_biometric_csv(client, seed, course1, reg1):
    iqac_login = await client.post("/auth/login", json={"email": "iqac@alpha.edu", "password": "pw"})
    headers = {"Authorization": f"Bearer {iqac_login.json()['access_token']}"}

    # Add two students and enroll in course1
    s1 = await client.post(
        f"/regulations/{reg1['regulation']}/students",
        json={"roll_no": "26CS101", "name": "Priya Menon", "email": "priya@alpha.edu"},
        headers=headers,
    )
    s2 = await client.post(
        f"/regulations/{reg1['regulation']}/students",
        json={"roll_no": "26CS102", "name": "Rohan Das", "email": "rohan@alpha.edu"},
        headers=headers,
    )
    assert s1.status_code == 201 and s2.status_code == 201

    enr = await client.post(
        f"/courses/{course1['course']}/enrollments/bulk",
        json={"student_ids": [s1.json()["id"], s2.json()["id"]], "term": "2026-Odd"},
        headers=headers,
    )
    assert enr.status_code == 201

    # Provision student logins & check onboarding checklist reaches 100% or high completion
    prov = await client.post(
        "/students/provision-logins",
        json={"default_password": "stuPass123"},
        headers=headers,
    )
    assert prov.status_code == 200

    # Verify biometric CSV import creates attendance session and matches rolls cleanly
    bio = await client.post(
        "/attendance/biometric-import",
        json={
            "course_id": course1["course"],
            "date": "2026-10-15",
            "slot": "Biometric Gate 09:00",
            "term": "2026-Odd",
            "csv_text": "roll_no,status\n26CS101,P\n26CS102,A\n99ZZ999,P",
        },
        headers=headers,
    )
    assert bio.status_code == 201, bio.text
    bdata = bio.json()
    assert bdata["imported_count"] == 2
    assert bdata["unmatched_roll_nos"] == ["99ZZ999"]

    roster = await client.get(f"/attendance/courses/{course1['course']}/roster?term=2026-Odd", headers=headers)
    assert roster.status_code == 200
    pct_by_roll = {s["roll_no"]: s["attendance_pct"] for s in roster.json()["students"]}
    assert pct_by_roll["26CS101"] == 100.0
    assert pct_by_roll["26CS102"] == 0.0

    # Check onboarding checklist metrics
    checklist = await client.get("/saas/onboarding-checklist", headers=headers)
    assert checklist.status_code == 200
    cl = checklist.json()
    done_keys = {step["key"] for step in cl["steps"] if step["done"]}
    assert {"departments", "programs_regulations", "courses", "students", "student_logins"}.issubset(done_keys)

    # Check backup status & tenant JSON snapshot export
    bk_status = await client.get("/saas/backups/status", headers=headers)
    assert bk_status.status_code == 200
    assert bk_status.json()["last_snapshot_supported"] is True
    assert bk_status.json()["counts"]["students"] >= 2

    export_res = await client.post("/saas/backups/export-json", headers=headers)
    assert export_res.status_code == 200
    snap = json.loads(export_res.text)
    assert snap["college"]["code"] == "ALPHA"
    assert len(snap["students"]) == 2
    assert snap["attendance_sessions_count"] == 1


@pytest.mark.asyncio
async def test_iqac_billing_scope_and_paid_unpaid_invoice_workflow(client, seed):
    # IQAC Admin logs in and creates a regular Faculty user
    iqac_login = await client.post("/auth/login", json={"email": "iqac@alpha.edu", "password": "pw"})
    assert iqac_login.status_code == 200
    iqac_headers = {"Authorization": f"Bearer {iqac_login.json()['access_token']}"}

    fac_create = await client.post(
        "/users",
        json={"email": "fac_billing_check@alpha.edu", "password": "pw", "role": "faculty"},
        headers=iqac_headers,
    )
    assert fac_create.status_code == 201, fac_create.text

    # Ordinary faculty MUST NOT access /saas/my-subscription billing
    client.cookies.clear()
    fac_login = await client.post("/auth/login", json={"email": "fac_billing_check@alpha.edu", "password": "pw"})
    assert fac_login.status_code == 200
    fac_headers = {"Authorization": f"Bearer {fac_login.json()['access_token']}"}
    client.cookies.clear()
    assert (await client.get("/saas/my-subscription", headers=fac_headers)).status_code == 403

    # IQAC generates an UNPAID proforma invoice first
    client.cookies.clear()
    proforma = await client.post(
        "/saas/my-subscription/checkout",
        json={"plan_code": "growth", "billing_cycle": "MONTHLY", "mark_paid": False},
        headers=iqac_headers,
    )
    assert proforma.status_code == 200, proforma.text
    pdata = proforma.json()
    assert pdata["invoice"]["status"] == "UNPAID"
    assert pdata["status"] == "TRIAL"

    sub_view = await client.get("/saas/my-subscription", headers=iqac_headers)
    assert sub_view.status_code == 200
    assert sub_view.json()["billing_summary"]["unpaid_count"] == 1
    assert sub_view.json()["billing_summary"]["unpaid_total_inr"] == pdata["invoice"]["total_inr"]

    # IQAC settles the unpaid invoice via Pay Now
    inv_id = pdata["invoice"]["id"]
    paid = await client.post(f"/saas/my-subscription/invoices/{inv_id}/pay", headers=iqac_headers)
    assert paid.status_code == 200, paid.text
    assert paid.json()["invoice"]["status"] == "PAID"
    assert paid.json()["subscription_status"] == "ACTIVE"

    # Super Admin issues an UNPAID invoice for Beta College, marks OVERDUE -> SUSPENDED, then marks PAID -> ACTIVE
    client.cookies.clear()
    admin_login = await client.post("/auth/login", json={"email": "admin@obe.io", "password": "pw"})
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    client.cookies.clear()

    issued = await client.post(
        "/saas/invoices",
        json={
            "college_id": seed["c2"],
            "plan_code": "enterprise",
            "billing_cycle": "ANNUAL",
            "status": "UNPAID",
            "notes": "PO-2026-BETA",
        },
        headers=admin_headers,
    )
    assert issued.status_code == 201, issued.text
    beta_inv_id = issued.json()["id"]
    assert issued.json()["status"] == "UNPAID"

    ledger = await client.get("/saas/invoices?status_filter=UNPAID", headers=admin_headers)
    assert ledger.status_code == 200
    assert any(i["id"] == beta_inv_id for i in ledger.json()["invoices"])

    overdue = await client.patch(
        f"/saas/invoices/{beta_inv_id}",
        json={"status": "OVERDUE", "sync_subscription": True},
        headers=admin_headers,
    )
    assert overdue.status_code == 200
    assert overdue.json()["status"] == "OVERDUE"

    settled = await client.patch(
        f"/saas/invoices/{beta_inv_id}",
        json={"status": "PAID", "sync_subscription": True},
        headers=admin_headers,
    )
    assert settled.status_code == 200
    assert settled.json()["status"] == "PAID"

    analytics = await client.get("/saas/analytics", headers=admin_headers)
    assert analytics.status_code == 200
    assert analytics.json()["collected_revenue_inr"] >= pdata["invoice"]["total_inr"] + issued.json()["total_inr"]

