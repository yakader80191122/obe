import io
import pytest
from openpyxl import Workbook

from app.services.admission_importer import (
    ENROLLMENT_SHEET_HEADERS,
    STUDENT_SHEET_HEADERS,
)


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


def _build_test_excel(students_data, enrollments_data=None) -> bytes:
    wb = Workbook()
    ws1 = wb.active
    ws1.title = "Student_Admissions"
    ws1.append(STUDENT_SHEET_HEADERS)
    for row in students_data:
        ws1.append(row)

    if enrollments_data:
        ws2 = wb.create_sheet(title="Course_Enrollments")
        ws2.append(ENROLLMENT_SHEET_HEADERS)
        for row in enrollments_data:
            ws2.append(row)

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


@pytest.mark.asyncio
async def test_download_admissions_template(client, seed, reg1):
    await _login(client, seed["iqac1"])
    r = await client.get("/admissions/template")
    assert r.status_code == 200
    assert "spreadsheetml" in r.headers["content-type"]
    assert len(r.content) > 1000


@pytest.mark.asyncio
async def test_validate_and_commit_admissions(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])

    # 1. Prepare Excel with 2 students and 1 enrollment
    excel_bytes = _build_test_excel(
        students_data=[
            ["TEST_STU_01", "Aarav Test", "aarav@test.edu", "9999999991", "CS", "B.Sc CS", "2024", "2024-2028", "M", "Merit"],
            ["TEST_STU_02", "Pooja Test", "pooja@test.edu", "9999999992", "CS", "B.Sc CS", "2024", "2024-2028", "F", "Merit"],
        ],
        enrollments_data=[
            ["TEST_STU_01", "CS101", "2026-Odd"],
            ["TEST_STU_02", "CS101", "2026-Odd"],
        ],
    )

    # 2. Test Dry-Run Validation
    files = {"file": ("admissions.xlsx", excel_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    val_res = await client.post("/admissions/validate", files=files)
    assert val_res.status_code == 200, val_res.text
    val_data = val_res.json()

    assert val_data["dry_run"] is True
    assert val_data["can_commit"] is True
    assert val_data["summary"]["valid_students"] == 2
    assert val_data["summary"]["valid_enrollments"] == 2

    # 3. Test Commit Import
    files_commit = {"file": ("admissions.xlsx", excel_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    commit_res = await client.post("/admissions/import", files=files_commit)
    assert commit_res.status_code == 200, commit_res.text
    commit_data = commit_res.json()

    assert commit_data["summary"]["created_students"] == 2
    assert commit_data["summary"]["created_enrollments"] == 2

    # 4. Verify in Stats Endpoint
    stats_res = await client.get("/admissions/stats")
    assert stats_res.status_code == 200
    stats = stats_res.json()
    assert stats["total_students"] >= 2
    assert stats["total_enrollments"] >= 2


@pytest.mark.asyncio
async def test_validation_errors_caught(client, seed, reg1):
    await _login(client, seed["iqac1"])

    # Invalid Excel missing student name and with invalid department code
    bad_excel = _build_test_excel(
        students_data=[
            ["", "", "", "", "UNKNOWN_DEPT", "", "", "", "", ""],
        ]
    )
    files = {"file": ("bad.xlsx", bad_excel, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = await client.post("/admissions/validate", files=files)
    assert r.status_code == 200
    data = r.json()
    assert data["can_commit"] is False
    assert data["summary"]["invalid_students"] >= 1
    assert len(data["students_preview"][0]["errors"]) >= 1


@pytest.mark.asyncio
async def test_admissions_cross_tenant_isolation(client, seed, reg1, course1):
    # Tenant 2 tries to upload enrollments for Tenant 1's course
    await _login(client, seed["iqac2"])

    excel_bytes = _build_test_excel(
        students_data=[
            ["T2_STU_01", "Tenant Two Student", "t2@univ.edu", "9999999999", "CS", "B.Sc CS", "2024", "2024-2028", "M", "Merit"],
        ],
        enrollments_data=[
            # "CS101" belongs to Tenant 1, so Tenant 2 should get error: course not in catalog
            ["T2_STU_01", "CS101", "2026-Odd"],
        ],
    )

    files = {"file": ("t2.xlsx", excel_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = await client.post("/admissions/validate", files=files)
    assert r.status_code == 200
    data = r.json()
    # Enrollment must report error because course1 belongs to Tenant 1
    assert data["summary"]["invalid_enrollments"] >= 1
    assert any("does not exist in college catalog" in err for err in data["enrollments_preview"][0]["errors"])
