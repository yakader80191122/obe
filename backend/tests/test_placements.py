import pytest
from app.models import Student
from app.models.placements import (
    Company, DriveType, OfferStatus, OfferType, PlacementDrive, ProgressionType,
    StudentPlacementOffer, StudentProgression,
)


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


@pytest.mark.asyncio
async def test_placement_company_and_drive_crud(client, seed):
    await _login(client, seed["iqac1"])

    # 1. Register Recruiter Company
    r_comp = await client.post("/placements/companies", json={
        "name": "Google",
        "industry": "Cloud & AI",
        "website": "https://careers.google.com",
        "contact_email": "recruiting@google.com",
    })
    assert r_comp.status_code == 201, r_comp.text
    c_data = r_comp.json()
    assert c_data["name"] == "Google"
    comp_id = c_data["id"]

    # Duplicate company conflict
    r_dup = await client.post("/placements/companies", json={
        "name": "Google",
        "industry": "Tech",
    })
    assert r_dup.status_code == 409

    # List companies
    r_list = await client.get("/placements/companies")
    assert r_list.status_code == 200
    assert any(c["id"] == comp_id for c in r_list.json())

    # 2. Organize Recruitment Drive
    r_drive = await client.post("/placements/drives", json={
        "company_id": comp_id,
        "title": "Google Campus Drive 2026-27",
        "academic_year": "2026-2027",
        "drive_date": "2026-11-20",
        "drive_type": "ON_CAMPUS",
        "job_role": "Software Engineer (L3)",
        "ctc_lpa": 24.5,
        "min_cgpa": 7.5,
    })
    assert r_drive.status_code == 201
    d_data = r_drive.json()
    assert d_data["title"] == "Google Campus Drive 2026-27"
    drive_id = d_data["id"]

    # List drives
    r_drives = await client.get("/placements/drives?academic_year=2026-2027")
    assert r_drives.status_code == 200
    assert any(d["id"] == drive_id for d in r_drives.json())


@pytest.mark.asyncio
async def test_placement_offers_and_nba_analytics(client, seed, reg1, session_factory):
    await _login(client, seed["iqac1"])

    # Setup: 2 Students, 1 Company
    async with session_factory() as s:
        s1 = Student(regulation_id=reg1["regulation"], roll_no="26PLC01", name="Candidate One", tenant_id=seed["c1"])
        s2 = Student(regulation_id=reg1["regulation"], roll_no="26PLC02", name="Candidate Two", tenant_id=seed["c1"])
        comp = Company(tenant_id=seed["c1"], name="Microsoft", industry="Software")
        s.add_all([s1, s2, comp])
        await s.commit()
        s1_id = s1.id
        s2_id = s2.id
        comp_id = comp.id

    # 1. Record Placement Offer for Student 1
    r_off = await client.post("/placements/offers", json={
        "student_id": s1_id,
        "company_id": comp_id,
        "academic_year": "2026-2027",
        "offer_type": "PLACEMENT",
        "job_role": "Software Engineer",
        "ctc_lpa": 18.0,
        "offer_date": "2026-10-15",
        "status": "ACCEPTED",
    })
    assert r_off.status_code == 201, r_off.text
    offer_id = r_off.json()["id"]

    # 2. Record Higher Studies Progression for Student 2 (NBA Criterion 4.5)
    r_prog = await client.post("/placements/progressions", json={
        "student_id": s2_id,
        "academic_year": "2026-2027",
        "progression_type": "HIGHER_STUDIES",
        "institution_or_startup": "Indian Institute of Science (IISc)",
        "program_or_sector": "M.Tech in Artificial Intelligence",
        "exam_qualified": "GATE CS 2026 (AIR 42)",
    })
    assert r_prog.status_code == 201, r_prog.text
    prog_id = r_prog.json()["id"]

    # 3. Verify NBA Criterion 4 Analytics
    r_ana = await client.get("/placements/analytics?academic_year=2026-2027")
    assert r_ana.status_code == 200
    analytics = r_ana.json()
    assert analytics["unique_students_placed"] >= 1
    assert analytics["higher_studies_count"] >= 1
    assert analytics["total_progressed_unique"] >= 2
    assert analytics["salary_metrics"]["highest_ctc_lpa"] >= 18.0
    assert analytics["salary_metrics"]["average_ctc_lpa"] >= 18.0

    # 4. Delete offer and progression
    r_del_off = await client.delete(f"/placements/offers/{offer_id}")
    assert r_del_off.status_code == 204
    r_del_prog = await client.delete(f"/placements/progressions/{prog_id}")
    assert r_del_prog.status_code == 204


@pytest.mark.asyncio
async def test_placements_cross_tenant_isolation(client, seed, reg1, session_factory):
    # Alpha college has a company
    async with session_factory() as s:
        comp = Company(tenant_id=seed["c1"], name="Alpha Corp", industry="IT")
        s.add(comp)
        await s.commit()
        alpha_comp_id = comp.id

    # Login as Beta college user
    await _login(client, seed["iqac2"])

    # Beta college cannot see Alpha Corp in company list
    r = await client.get("/placements/companies")
    assert r.status_code == 200
    assert not any(c["id"] == alpha_comp_id for c in r.json())
