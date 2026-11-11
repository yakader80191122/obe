import pytest
from app.models import CO, Course
from app.models.lms import CourseMaterial, LectureDeliveryLog, MaterialType, PedagogyType


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


@pytest.mark.asyncio
async def test_lecture_log_and_co_progress_flow(client, seed, course1):
    await _login(client, seed["iqac1"])
    c_id = course1["course"]
    co_id = course1["co"]

    # 1. Log Lecture 1 with CO tagging and Chalk & Talk pedagogy
    r_log1 = await client.post(f"/lms/courses/{c_id}/lectures", json={
        "term": "2026-Odd",
        "lecture_no": 1,
        "delivery_date": "2026-09-01",
        "unit": 1,
        "topic": "Overview of Discrete Mathematical Structures",
        "co_id": co_id,
        "pedagogy": "CHALK_AND_TALK",
        "duration_minutes": 60,
        "remarks": "Covered foundational axioms",
    })
    assert r_log1.status_code == 201, r_log1.text
    l1_data = r_log1.json()
    assert l1_data["lecture_no"] == 1
    log1_id = l1_data["id"]

    # 2. Log Lecture 2 with PPT Presentation pedagogy
    r_log2 = await client.post(f"/lms/courses/{c_id}/lectures", json={
        "term": "2026-Odd",
        "lecture_no": 2,
        "delivery_date": "2026-09-03",
        "unit": 1,
        "topic": "Propositional Logic and Truth Tables",
        "co_id": co_id,
        "pedagogy": "PPT_PRESENTATION",
        "duration_minutes": 60,
    })
    assert r_log2.status_code == 201

    # 3. List lectures
    r_list = await client.get(f"/lms/courses/{c_id}/lectures?term=2026-Odd")
    assert r_list.status_code == 200
    logs = r_list.json()
    assert len(logs) == 2
    assert logs[0]["lecture_no"] == 1
    assert logs[0]["pedagogy"] == "CHALK_AND_TALK"
    assert logs[1]["pedagogy"] == "PPT_PRESENTATION"

    # 4. Check CO Delivery Progress calculation
    r_prog = await client.get(f"/lms/courses/{c_id}/progress?term=2026-Odd")
    assert r_prog.status_code == 200
    prog = r_prog.json()
    assert prog["total_lectures_delivered"] == 2
    assert prog["total_hours_delivered"] == 2.0
    assert "co_progress" in prog
    co_item = next((item for item in prog["co_progress"] if item["co_id"] == co_id), None)
    assert co_item is not None
    assert co_item["delivered_lectures"] == 2
    assert co_item["delivered_hours"] == 2.0
    assert co_item["status"] in ["IN_PROGRESS", "ON_TRACK", "COMPLETED"]

    # Pedagogy breakdown should have CHALK_AND_TALK: 1 and PPT_PRESENTATION: 1
    assert prog["pedagogy_breakdown"].get("CHALK_AND_TALK") == 1
    assert prog["pedagogy_breakdown"].get("PPT_PRESENTATION") == 1

    # 5. Delete Lecture 1
    r_del = await client.delete(f"/lms/courses/{c_id}/lectures/{log1_id}")
    assert r_del.status_code == 204

    # Verify deleted
    r_list_after = await client.get(f"/lms/courses/{c_id}/lectures?term=2026-Odd")
    assert len(r_list_after.json()) == 1


@pytest.mark.asyncio
async def test_course_materials_flow(client, seed, course1):
    await _login(client, seed["iqac1"])
    c_id = course1["course"]
    co_id = course1["co"]

    # 1. Create Course Material
    r_mat = await client.post(f"/lms/courses/{c_id}/materials", json={
        "title": "Unit 1 Detailed Lecture Notes & Solved Proofs",
        "unit": 1,
        "co_id": co_id,
        "material_type": "LECTURE_NOTES",
        "file_url": "https://storage.obe.edu/notes/unit1.pdf",
        "description": "Comprehensive notes covering propositional and predicate calculus",
    })
    assert r_mat.status_code == 201, r_mat.text
    mat = r_mat.json()
    assert mat["title"] == "Unit 1 Detailed Lecture Notes & Solved Proofs"
    assert mat["material_type"] == "LECTURE_NOTES"
    mat_id = mat["id"]

    # 2. List Course Materials
    r_list = await client.get(f"/lms/courses/{c_id}/materials")
    assert r_list.status_code == 200
    materials = r_list.json()
    assert len(materials) >= 1
    assert any(m["id"] == mat_id for m in materials)

    # 3. Delete Material
    r_del = await client.delete(f"/lms/courses/{c_id}/materials/{mat_id}")
    assert r_del.status_code == 204


@pytest.mark.asyncio
async def test_lms_cross_tenant_isolation(client, seed, course1):
    # Alpha college has course1
    c_id = course1["course"]

    # Login as Beta college user
    await _login(client, seed["iqac2"])

    # Beta college cannot list Alpha college lecture logs
    r = await client.get(f"/lms/courses/{c_id}/lectures")
    assert r.status_code == 404

    # Beta college cannot log a lecture for Alpha course
    r_post = await client.post(f"/lms/courses/{c_id}/lectures", json={
        "term": "2026-Odd",
        "lecture_no": 1,
        "delivery_date": "2026-09-01",
        "unit": 1,
        "topic": "Hacked Lecture",
        "pedagogy": "CHALK_AND_TALK",
        "duration_minutes": 60,
    })
    assert r_post.status_code == 404
