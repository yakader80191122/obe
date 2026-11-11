import pytest
from openpyxl import load_workbook
import io
from app.imports.excel_sync import (
    build_students_template, parse_students_excel,
    build_courses_template, parse_courses_excel,
    build_copo_matrix_template, parse_copo_matrix_excel
)

def test_students_excel_roundtrip():
    template_bytes = build_students_template()
    assert len(template_bytes) > 0

    rows, errors = parse_students_excel(template_bytes)
    assert len(errors) == 0
    assert len(rows) == 3
    assert rows[0]["roll_no"] == "2024CS001"
    assert rows[0]["name"] == "Aarav Sharma"

def test_courses_excel_roundtrip():
    template_bytes = build_courses_template()
    assert len(template_bytes) > 0

    rows, errors = parse_courses_excel(template_bytes)
    assert len(errors) == 0
    assert len(rows) == 3
    assert rows[0]["code"] == "CS101"
    assert rows[0]["credits"] == 4.0

def test_copo_matrix_roundtrip():
    cos = ["CO1", "CO2"]
    pos = ["PO1", "PO2", "PO3"]
    template_bytes = build_copo_matrix_template("CS101", cos, pos)
    assert len(template_bytes) > 0

    mappings, errors = parse_copo_matrix_excel(template_bytes, pos)
    assert len(errors) == 0

async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text

@pytest.mark.asyncio
async def test_excel_sync_api_endpoints(client, seed):
    await _login(client, seed["iqac1"])
    
    # Download student template
    res = await client.get("/sync/excel/templates/students")
    assert res.status_code == 200
    assert "spreadsheetml" in res.headers["content-type"]

    # Download course template
    res = await client.get("/sync/excel/templates/courses")
    assert res.status_code == 200
    assert "spreadsheetml" in res.headers["content-type"]

    # Import students from template
    files = {"file": ("students.xlsx", build_students_template(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    res = await client.post("/sync/excel/students/import", files=files)
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["created"] == 3
