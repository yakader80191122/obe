"""Tests for Phase 14 (Module #14): Research, Publications, Patents, Grants & PG/PhD Supervision."""
import io
import pytest
from openpyxl import load_workbook

from tests.conftest import login


@pytest.mark.asyncio
async def test_research_publications_h_index_patents_and_grants(client, seed, reg1):
    await login(client, seed["iqac1"])

    # Log 4 publications with citations [12, 5, 3, 1] -> exact H-index = 3
    for idx, (indexing, cit) in enumerate([("SCI", 12), ("SCOPUS", 5), ("IEEE", 3), ("UGC_CARE", 1)], start=1):
        r = await client.post("/research/publications", json={
            "author_name": "Dr. S. Subramanian",
            "department_id": reg1["department"],
            "title": f"Deep OBE Analytics Paper {idx}",
            "pub_type": "JOURNAL",
            "indexing": indexing,
            "journal_or_venue": f"IEEE Transactions Vol {idx}",
            "publication_year": 2026,
            "doi": f"10.1109/obe.2026.{idx}",
            "impact_factor": 4.2,
            "citations_count": cit,
        })
        assert r.status_code == 201, r.text

    # Add Patent & check duplicate 409
    pat = await client.post("/research/patents", json={
        "application_no": "202641009911",
        "title": "Automated CO-PO Exam Seater",
        "inventors": "Dr. S. Subramanian, R. Kumar",
        "department_id": reg1["department"],
        "jurisdiction": "INDIA",
        "status": "GRANTED",
        "filing_date": "2025-05-10",
        "grant_date": "2026-09-01",
    })
    assert pat.status_code == 201
    assert (await client.post("/research/patents", json={
        "application_no": "202641009911", "title": "Dup Patent", "inventors": "Dr. Alpha",
    })).status_code == 409

    # Add Funded Project
    prj = await client.post("/research/projects", json={
        "pi_name": "Dr. S. Subramanian",
        "department_id": reg1["department"],
        "project_title": "AI Adaptive Learning Labs",
        "project_type": "RESEARCH_GRANT",
        "funding_agency": "DST-SERB",
        "sanction_ref_no": "CRG/2026/001122",
        "sanctioned_amount": 2500000,
        "amount_received": 1250000,
    })
    assert prj.status_code == 201

    ana = (await client.get("/research/analytics")).json()
    assert ana["total_publications"] == 4
    assert ana["total_citations"] == 21
    assert ana["h_index"] == 3
    assert ana["granted_patents"] == 1
    assert ana["total_sanctioned_amount"] == 2500000.0


@pytest.mark.asyncio
async def test_phd_scholar_supervision_milestones_and_naac_excel(client, seed, reg1):
    await login(client, seed["iqac1"])
    r_sc = await client.post("/research/scholars", json={
        "registration_no": "PHD-2026-001",
        "scholar_name": "K. Divya",
        "department_id": reg1["department"],
        "program_type": "PHD",
        "registration_mode": "FULL_TIME",
        "guide_name": "Dr. Meena",
        "research_area": "Federated Learning in Healthcare",
        "enrollment_date": "2024-01-15",
    })
    assert r_sc.status_code == 201
    sc_id = r_sc.json()["id"]

    # Advance through DC_REVIEW -> SYNOPSIS -> DEGREE_AWARD
    await client.post(f"/research/scholars/{sc_id}/milestones", json={"milestone_type": "DC_REVIEW", "outcome": "COMPLETED", "remarks": "Literature review cleared"})
    r_syn = await client.post(f"/research/scholars/{sc_id}/milestones", json={"milestone_type": "SYNOPSIS", "outcome": "COMPLETED"})
    assert r_syn.json()["scholar_stage"] == "SYNOPSIS_SUBMITTED"
    r_aw = await client.post(f"/research/scholars/{sc_id}/milestones", json={"milestone_type": "DEGREE_AWARD", "outcome": "COMPLETED"})
    assert r_aw.json()["scholar_stage"] == "AWARDED" and r_aw.json()["scholar_status"] == "AWARDED"

    # Log a publication so workbook has rows, and verify NAAC Criterion 3 multi-sheet Excel export
    await client.post("/research/publications", json={
        "author_name": "K. Divya", "title": "Federated MRI Classification",
        "indexing": "SCI", "journal_or_venue": "IEEE JBHI", "publication_year": 2026,
    })
    r_xls = await client.get("/research/naac-criterion3.xlsx")
    assert r_xls.status_code == 200
    wb = load_workbook(io.BytesIO(r_xls.content))
    assert {"3.3 Publications", "3.4 Patents & IPR", "3.1 Grants & Consultancy", "3.2 PG & PhD Scholars"}.issubset(set(wb.sheetnames))


@pytest.mark.asyncio
async def test_research_dynamic_rbac_school_module_flag_and_verification(client, seed, reg1):
    # Beta configured as SCHOOL_K12 by Super Admin auto-disables research module flag by default
    await login(client, seed["admin"])
    await client.put(f"/colleges/{seed['c2']}/config", json={"institution_type": "SCHOOL_K12", "apply_preset_defaults": True})
    await login(client, seed["iqac2"])
    ana_school = (await client.get("/research/analytics")).json()
    assert ana_school["is_school_mode"] is True and ana_school["module_enabled"] is False

    # Dynamic role separation on Alpha
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    rc_role_id = next(r["id"] for r in roles if r["code"] == "RESEARCH_COORDINATOR")
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")
    lib_role_id = next(r["id"] for r in roles if r["code"] == "LIBRARIAN")

    await client.post("/users", json={"email": "fac.res@alpha.edu", "password": "pw", "role": "faculty"})
    await client.post("/users", json={"email": "dean.res@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": rc_role_id})
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26RS01", "name": "Stu"})).json()["id"]
    await client.post("/users", json={"email": "stu.res@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": stu_role_id, "linked_student_id": st1})
    await client.post("/users", json={"email": "lib.res@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": lib_role_id})

    # Faculty logs publication, CANNOT self-verify for NAAC audit (403)
    await login(client, "fac.res@alpha.edu")
    pub = (await client.post("/research/publications", json={
        "author_name": "Faculty R", "title": "Paper Draft", "journal_or_venue": "Conf", "publication_year": 2026,
    })).json()
    assert (await client.post(f"/research/publications/{pub['id']}/verify")).status_code == 403

    # Research Coordinator verifies publication & downloads NAAC workbook (200)
    await login(client, "dean.res@alpha.edu")
    r_ver = await client.post(f"/research/publications/{pub['id']}/verify")
    assert r_ver.status_code == 200 and r_ver.json()["verification_status"] == "VERIFIED"
    assert (await client.get("/research/naac-criterion3.xlsx")).status_code == 200

    # Student & Librarian blocked (403)
    await login(client, "stu.res@alpha.edu")
    assert (await client.get("/research/publications")).status_code == 403
    await login(client, "lib.res@alpha.edu")
    assert (await client.get("/research/publications")).status_code == 403


@pytest.mark.asyncio
async def test_research_cross_tenant_isolation(client, seed):
    await login(client, seed["iqac1"])
    pub = (await client.post("/research/publications", json={
        "author_name": "Alpha Prof", "title": "Alpha Research", "journal_or_venue": "J1",
    })).json()
    sc = (await client.post("/research/scholars", json={
        "registration_no": "ALP-PHD-1", "scholar_name": "Alpha Scholar", "guide_name": "Alpha Prof", "research_area": "Quantum",
    })).json()

    await login(client, seed["iqac2"])
    assert len((await client.get("/research/publications")).json()) == 0
    assert len((await client.get("/research/scholars")).json()) == 0
    assert (await client.delete(f"/research/publications/{pub['id']}")).status_code == 404
    assert (await client.post(f"/research/scholars/{sc['id']}/milestones", json={"milestone_type": "DC_REVIEW"})).status_code == 404
