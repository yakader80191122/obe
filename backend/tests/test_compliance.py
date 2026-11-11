import io
import pytest
from openpyxl import load_workbook


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


@pytest.mark.asyncio
async def test_compliance_readiness_checklist(client, seed):
    await _login(client, seed["iqac1"])

    r = await client.get("/compliance/readiness?academic_year=2026-2027")
    assert r.status_code == 200, r.text
    data = r.json()

    assert "nba_readiness_pct" in data
    assert "naac_readiness_pct" in data
    assert data["total_checks"] >= 5
    assert len(data["checklist"]) >= 5

    # Check that key criteria exist in checklist
    check_ids = [item["id"] for item in data["checklist"]]
    assert "c1_vision" in check_ids
    assert "c2_curriculum" in check_ids
    assert "c3_attainment" in check_ids
    assert "c4_placements" in check_ids


@pytest.mark.asyncio
async def test_nba_sar_excel_exporter(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg_id = reg1["regulation"]

    r = await client.get(f"/compliance/nba-sar.xlsx?regulation_id={reg_id}&academic_year=2026-2027")
    assert r.status_code == 200, r.text
    assert "spreadsheetml" in r.headers["content-type"]
    assert "attachment" in r.headers["content-disposition"]

    # Verify workbook structure with openpyxl
    wb = load_workbook(io.BytesIO(r.content))
    sheet_names = wb.sheetnames
    assert "SAR Executive Summary" in sheet_names
    assert "Criterion 1 - PEO & Mission" in sheet_names
    assert "Criterion 2 - Teaching-Learning" in sheet_names
    assert "Criterion 3 - Attainment & CQI" in sheet_names
    assert "Criterion 4 - Placements & HS" in sheet_names


@pytest.mark.asyncio
async def test_naac_ssr_excel_exporter(client, seed):
    await _login(client, seed["iqac1"])

    r = await client.get("/compliance/naac-ssr.xlsx?academic_year=2026-2027")
    assert r.status_code == 200, r.text
    assert "spreadsheetml" in r.headers["content-type"]

    # Verify workbook structure with openpyxl
    wb = load_workbook(io.BytesIO(r.content))
    sheet_names = wb.sheetnames
    assert "Institution Profile" in sheet_names
    assert "Metric 1 - Curricular Aspects" in sheet_names
    assert "Metric 2 - Learning Outcomes" in sheet_names
    assert "Metric 5 - Student Progression" in sheet_names


@pytest.mark.asyncio
async def test_compliance_cross_tenant_isolation(client, seed, reg1):
    reg_id = reg1["regulation"]

    # Login as Beta college user
    await _login(client, seed["iqac2"])

    # Beta college cannot download Alpha college's regulation SAR
    r = await client.get(f"/compliance/nba-sar.xlsx?regulation_id={reg_id}&academic_year=2026-2027")
    assert r.status_code == 404
