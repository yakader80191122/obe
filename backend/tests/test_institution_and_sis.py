"""Tests for Phase 8A (Universal Institution Config + Dynamic RBAC) and Phase 8B (SIS Profiles & Documents)."""
import io
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_institution_config_presets_for_schools_and_colleges(client, seed):
    await login(client, seed["iqac1"])

    # 1. Default auto-created config should be ENGINEERING_TECH
    r_cfg = await client.get("/institution/config")
    assert r_cfg.status_code == 200
    assert r_cfg.json()["institution_type"] == "ENGINEERING_TECH"
    assert r_cfg.json()["enabled_modules"]["research"] is True

    # 2. Tenant IQAC CANNOT self-switch institution mode or paid modules (403), but CAN update terminology
    r_block_type = await client.put(
        "/institution/config",
        json={"institution_type": "SCHOOL_K12", "apply_preset_defaults": True},
    )
    assert r_block_type.status_code == 403
    r_block_mods = await client.put(
        "/institution/config",
        json={"enabled_modules": {"research": False}},
    )
    assert r_block_mods.status_code == 403
    r_term = await client.put(
        "/institution/config",
        json={"terminology": {"courses": "Subjects & Papers"}},
    )
    assert r_term.status_code == 200
    assert r_term.json()["terminology"]["courses"] == "Subjects & Papers"

    # 3. Super Admin switches college 1 to K-12 School mode with preset defaults
    await login(client, seed["admin"])
    r_upd = await client.put(
        f"/colleges/{seed['c1']}/config",
        json={"institution_type": "SCHOOL_K12", "apply_preset_defaults": True},
    )
    assert r_upd.status_code == 200, r_upd.text
    data = r_upd.json()
    assert data["institution_type"] == "SCHOOL_K12"
    assert data["terminology"]["program"] == "Grade / Class"
    assert data["terminology"]["faculty"] == "Teacher"
    assert data["enabled_modules"]["research"] is False
    assert data["enabled_modules"]["placements"] is False
    assert any(f["key"] == "pickup_stop" for f in data["student_custom_fields"])

    # 4. Super Admin can also onboard a Composite Engineering + Arts & Science college directly
    r_comp = await client.post(
        "/colleges",
        json={
            "name": "Apex Engineering & Arts College",
            "code": "APEX",
            "institution_type": "COMPOSITE_COLLEGE",
        },
    )
    assert r_comp.status_code == 201, r_comp.text
    assert r_comp.json()["institution_type"] == "COMPOSITE_COLLEGE"
    assert r_comp.json()["enabled_modules"]["obe"] is True

    # 5. Verify IQAC /auth/me hydrates Super Admin's updated institution_config
    await login(client, seed["iqac1"])
    me = (await client.get("/auth/me")).json()
    assert me["institution_config"]["institution_type"] == "SCHOOL_K12"
    assert "*" in me["permissions"]


@pytest.mark.asyncio
async def test_dynamic_roles_permissions_and_enforcement(client, seed, reg1):
    # Super Admin configures college 1 as K-12 School, then IQAC seeds school role presets
    await login(client, seed["admin"])
    await client.put(f"/colleges/{seed['c1']}/config", json={"institution_type": "SCHOOL_K12", "apply_preset_defaults": True})
    await login(client, seed["iqac1"])
    r_seed = await client.post("/institution/roles/seed-presets")
    assert r_seed.status_code == 200, r_seed.text
    codes = {r["code"] for r in r_seed.json()["roles"]}
    assert {"PRINCIPAL", "CLASS_TEACHER", "LIBRARIAN", "FINANCE_OFFICER", "STUDENT_PORTAL", "PARENT_PORTAL"} <= codes

    # Create a custom narrow role: SIS Document Verifier only
    r_role = await client.post(
        "/institution/roles",
        json={
            "code": "ADMISSION_VERIFIER",
            "display_name": "Admission Verification Desk",
            "portal_scope": "CUSTOM_STAFF",
            "permissions": ["sis.profiles.view", "sis.documents.verify"],
        },
    )
    assert r_role.status_code == 201, r_role.text
    verifier_role_id = r_role.json()["id"]

    # Create user bound directly to this custom role
    r_user = await client.post(
        "/users",
        json={
            "email": "verifier@alpha.edu",
            "password": "pw",
            "role": "faculty",
            "custom_role_id": verifier_role_id,
        },
    )
    assert r_user.status_code == 201, r_user.text
    assert r_user.json()["custom_role_code"] == "ADMISSION_VERIFIER"

    # Login as verifier user -> verify dynamic permissions work & non-permitted routes are 403
    await login(client, "verifier@alpha.edu")
    me = (await client.get("/auth/me")).json()
    assert me["custom_role"]["code"] == "ADMISSION_VERIFIER"
    assert me["permissions"] == ["sis.profiles.view", "sis.documents.verify"]

    # Allowed: list students & sis compliance summary
    assert (await client.get("/students")).status_code == 200
    assert (await client.get("/sis/compliance-summary")).status_code == 200

    # Blocked: edit profile (not granted), finance, legacy OBE course creation, or role management
    s_id_res = await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    assert s_id_res.status_code == 200
    st1 = (await client.post(
        f"/regulations/{reg1['regulation']}/students",
        json={"roll_no": "S001", "name": "Student One"},
    )).json()["id"]

    await login(client, "verifier@alpha.edu")
    assert (await client.put(f"/sis/students/{st1}/profile", json={"gender": "FEMALE"})).status_code == 403
    assert (await client.get("/finance/stats")).status_code == 403
    assert (await client.get("/users")).status_code == 403


@pytest.mark.asyncio
async def test_sis_360_profile_document_upload_verify_and_student_portal(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")

    # Create two students in Alpha
    st1 = (await client.post(
        f"/regulations/{reg1['regulation']}/students",
        json={"roll_no": "26CS01", "name": "Aarav Kumar"},
    )).json()["id"]
    st2 = (await client.post(
        f"/regulations/{reg1['regulation']}/students",
        json={"roll_no": "26CS02", "name": "Diya Nair"},
    )).json()["id"]

    # Seed document requirements
    r_reqs = await client.post("/sis/requirements/seed-defaults")
    assert r_reqs.status_code == 200 and len(r_reqs.json()) >= 5

    # Update 360 profile including dynamic custom fields
    r_prof = await client.put(
        f"/sis/students/{st1}/profile",
        json={
            "email": "aarav@alpha.edu",
            "phone": "9876543210",
            "admission_no": "ADM-2026-001",
            "blood_group": "O+",
            "guardian_name": "Rajesh Kumar",
            "guardian_relation": "Father",
            "guardian_phone": "9876500001",
            "academic_status": "ACTIVE",
            "section_or_batch": "2026-2030 CSE-A",
            "extra_attributes": {"abc_apaar_id": "ABC-99887766", "cutoff_score": 194.5},
        },
    )
    assert r_prof.status_code == 200, r_prof.text
    assert r_prof.json()["extra_attributes"]["abc_apaar_id"] == "ABC-99887766"

    # Upload a PDF file to st1's document vault
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
    r_up = await client.post(
        f"/sis/students/{st1}/documents/upload",
        data={"doc_type": "ID_PROOF", "title": "Aadhaar Card", "document_number": "XXXX-1234"},
        files={"file": ("aadhaar.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
    )
    assert r_up.status_code == 201, r_up.text
    doc_id = r_up.json()["id"]
    assert r_up.json()["status"] == "PENDING"
    assert r_up.json()["has_file"] is True

    # Download streamed binary file & verify bytes
    r_dl = await client.get(f"/sis/documents/{doc_id}/file")
    assert r_dl.status_code == 200
    assert r_dl.content == pdf_bytes
    assert r_dl.headers["content-type"] == "application/pdf"

    # Verify document
    r_ver = await client.patch(
        f"/sis/documents/{doc_id}/verify",
        json={"status": "VERIFIED", "remarks": "Original verified at admission desk"},
    )
    assert r_ver.status_code == 200 and r_ver.json()["status"] == "VERIFIED"

    # Fetch 360 dossier and verify checklist completion updated
    r_360 = await client.get(f"/sis/students/{st1}/360")
    assert r_360.status_code == 200
    d360 = r_360.json()
    assert d360["student"]["name"] == "Aarav Kumar"
    assert d360["profile"]["guardian_name"] == "Rajesh Kumar"
    id_check = next(c for c in d360["checklist"] if c["doc_type"] == "ID_PROOF")
    assert id_check["status"] == "VERIFIED"
    assert d360["checklist_completion"]["mandatory_verified"] >= 1

    # Provision a STUDENT_PORTAL login linked ONLY to st1
    roles = (await client.get("/institution/roles")).json()
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")
    await client.post(
        "/users",
        json={
            "email": "aarav.student@alpha.edu",
            "password": "pw",
            "role": "faculty",
            "custom_role_id": stu_role_id,
            "linked_student_id": st1,
        },
    )

    # Login as student Aarav
    await login(client, "aarav.student@alpha.edu")
    # Allowed on own 360 profile
    assert (await client.get(f"/sis/students/{st1}/360")).status_code == 200
    # Blocked from viewing Diya's (st2) 360 profile or downloading another's doc or viewing /users
    assert (await client.get(f"/sis/students/{st2}/360")).status_code == 403
    assert (await client.get("/users")).status_code == 403
    assert (await client.get("/students")).status_code == 403


@pytest.mark.asyncio
async def test_sis_and_roles_cross_tenant_isolation(client, seed, reg1):
    await login(client, seed["iqac1"])
    st1 = (await client.post(
        f"/regulations/{reg1['regulation']}/students",
        json={"roll_no": "T1-001", "name": "Alpha Student"},
    )).json()["id"]
    r_role = await client.post(
        "/institution/roles",
        json={"code": "ALPHA_ONLY", "display_name": "Alpha Role", "permissions": ["sis.profiles.view"]},
    )
    role_id = r_role.json()["id"]
    r_doc = await client.post(
        f"/sis/students/{st1}/documents",
        json={"doc_type": "ID_PROOF", "title": "Alpha Doc", "external_url": "https://example.com/1"},
    )
    doc_id = r_doc.json()["id"]

    # Login as Beta College IQAC
    await login(client, seed["iqac2"])
    assert (await client.get(f"/sis/students/{st1}/360")).status_code == 404
    assert (await client.put(f"/sis/students/{st1}/profile", json={"city": "Hack"})).status_code == 404
    assert (await client.patch(f"/sis/documents/{doc_id}/verify", json={"status": "VERIFIED"})).status_code == 404
    assert (await client.put(f"/institution/roles/{role_id}", json={"display_name": "Pwned"})).status_code == 404
    assert (await client.delete(f"/institution/roles/{role_id}")).status_code == 404

