"""Tests for Phase 15 (Module #17): Alumni Network, Events, Contributions & OBE Survey Outreach."""
import io
import pytest
from openpyxl import load_workbook

from tests.conftest import login


@pytest.mark.asyncio
async def test_alumni_cohort_migration_directory_and_events_rsvp(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "22AL01", "name": "Vikram Aditya", "email": "vikram@alumni.edu"})
    await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "22AL02", "name": "Divya S", "email": "divya@alumni.edu"})

    # 1. Migrate graduated regulation cohort into Alumni Directory
    r_mig = await client.post("/alumni/migrate-cohort", json={
        "regulation_id": reg1["regulation"], "graduation_year": 2025, "chapter": "Bengaluru Chapter",
    })
    assert r_mig.status_code == 200, r_mig.text
    assert r_mig.json()["migrated_count"] == 2 and r_mig.json()["skipped_existing_count"] == 0

    # Re-running is strictly idempotent
    r_mig2 = await client.post("/alumni/migrate-cohort", json={
        "regulation_id": reg1["regulation"], "graduation_year": 2025, "chapter": "Bengaluru Chapter",
    })
    assert r_mig2.json()["migrated_count"] == 0 and r_mig2.json()["skipped_existing_count"] == 2

    profiles = (await client.get("/alumni/profiles")).json()
    p1_id = profiles[0]["id"]

    # 2. Update Alumnus profile with company, referral & mentorship flags
    r_upd = await client.put(f"/alumni/profiles/{p1_id}", json={
        "roll_no": profiles[0]["roll_no"],
        "full_name": profiles[0]["full_name"],
        "graduation_year": 2025,
        "chapter": "Bengaluru Chapter",
        "current_company": "Google India",
        "designation": "Software Engineer",
        "city": "Bengaluru",
        "is_mentor_volunteer": True,
        "referral_open": True,
    })
    assert r_upd.status_code == 200

    # 3. Create Career Talk event & test idempotent RSVP update
    r_ev = await client.post("/alumni/events", json={
        "title": "System Design Alumni Talk",
        "event_type": "CAREER_TALK",
        "event_date": "2026-12-10",
        "location_or_link": "Main Auditorium",
        "chapter": "Bengaluru Chapter",
        "speaker_alumni_id": p1_id,
    })
    assert r_ev.status_code == 201
    ev_id = r_ev.json()["id"]

    assert (await client.post(f"/alumni/events/{ev_id}/rsvp", json={"alumni_id": p1_id, "rsvp_status": "MAYBE"})).json()["rsvp_status"] == "MAYBE"
    assert (await client.post(f"/alumni/events/{ev_id}/rsvp", json={"alumni_id": p1_id, "rsvp_status": "GOING"})).json()["rsvp_status"] == "GOING"
    events = (await client.get("/alumni/events")).json()
    assert events[0]["rsvp_count"] == 1 and events[0]["attendees"][0]["rsvp_status"] == "GOING"


@pytest.mark.asyncio
async def test_alumni_contributions_obe_surveys_and_naac_54_excel(client, seed, reg1):
    await login(client, seed["iqac1"])
    prof = (await client.post("/alumni/profiles", json={
        "full_name": "Arun Krishnan", "graduation_year": 2018, "current_company": "Zoho Corp", "is_mentor_volunteer": True,
    })).json()

    # Contributions
    await client.post("/alumni/contributions", json={
        "alumni_id": prof["id"], "contribution_type": "SCHOLARSHIP_FUND",
        "title": "Merit Scholarship Endowment", "amount_value": 150000,
    })
    await client.post("/alumni/contributions", json={
        "alumni_id": prof["id"], "contribution_type": "BOOKS_EQUIPMENT",
        "title": "Robotics Lab Kits Donated", "amount_value": 25000,
    })

    # Link an OBE Alumni Survey
    r_sv = await client.post("/surveys", json={
        "title": "2025 Batch Alumni PEO/PO Feedback",
        "kind": "alumni",
        "program_id": reg1["program"],
        "regulation_id": reg1["regulation"],
        "questions": [{"prompt": "Relevance of curriculum to industry?", "order": 1}],
    })
    assert r_sv.status_code == 201
    sv_id = r_sv.json()["id"]

    obe_links = (await client.get("/alumni/obe-surveys")).json()
    assert len(obe_links) == 1 and obe_links[0]["fill_path"] == f"/surveys/{sv_id}/fill"

    ana = (await client.get("/alumni/analytics")).json()
    assert ana["total_endowment_amount"] == 175000.0
    assert ana["alumni_surveys_count"] == 1

    # Export NAAC Metric 5.4 multi-sheet Excel
    r_xls = await client.get("/alumni/naac-54.xlsx")
    assert r_xls.status_code == 200
    wb = load_workbook(io.BytesIO(r_xls.content))
    assert {"5.4.1 Alumni Directory", "5.4.2 Contributions", "Alumni Events & Talks"}.issubset(set(wb.sheetnames))


@pytest.mark.asyncio
async def test_alumni_dynamic_rbac_and_permissions(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    tpo_role_id = next(r["id"] for r in roles if r["code"] == "PLACEMENT_OFFICER")
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")
    view_role = (await client.post("/institution/roles", json={
        "code": "ALUMNI_VIEWER", "display_name": "Alumni Reader",
        "portal_scope": "CUSTOM_STAFF", "permissions": ["alumni.view"],
    })).json()

    await client.post("/users", json={"email": "tpo.alm@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": tpo_role_id})
    await client.post("/users", json={"email": "viewer.alm@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": view_role["id"]})
    await client.post("/users", json={"email": "fac.alm@alpha.edu", "password": "pw", "role": "faculty"})
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26AL9", "name": "Stu"})).json()["id"]
    await client.post("/users", json={"email": "stu.alm@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": stu_role_id, "linked_student_id": st1})

    # Placement Officer manages alumni cleanly while blocked on HR
    await login(client, "tpo.alm@alpha.edu")
    assert (await client.get("/hr/employees")).status_code == 403
    p = (await client.post("/alumni/profiles", json={"full_name": "Meera Nair", "graduation_year": 2021})).json()

    # Viewer can read profiles, cannot delete or migrate cohorts
    await login(client, "viewer.alm@alpha.edu")
    assert len((await client.get("/alumni/profiles")).json()) == 1
    assert (await client.delete(f"/alumni/profiles/{p['id']}")).status_code == 403

    # Faculty & Student without alumni permissions blocked 403
    await login(client, "fac.alm@alpha.edu")
    assert (await client.get("/alumni/profiles")).status_code == 403
    await login(client, "stu.alm@alpha.edu")
    assert (await client.get("/alumni/profiles")).status_code == 403


@pytest.mark.asyncio
async def test_alumni_cross_tenant_isolation(client, seed):
    await login(client, seed["iqac1"])
    p = (await client.post("/alumni/profiles", json={"full_name": "Alpha Grad", "graduation_year": 2023})).json()
    ev = (await client.post("/alumni/events", json={
        "title": "Alpha Meet", "event_date": "2026-12-01", "location_or_link": "Hall",
    })).json()

    await login(client, seed["iqac2"])
    assert len((await client.get("/alumni/profiles")).json()) == 0
    assert (await client.delete(f"/alumni/profiles/{p['id']}")).status_code == 404
    assert (await client.delete(f"/alumni/events/{ev['id']}")).status_code == 404

