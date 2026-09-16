import pytest

async def test_create_and_list_rubrics(client, seed, course1):
    # Log in as HOD/IQAC
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})

    # Create a rubric template
    payload = {
        "name": "Project Proposal Rubric",
        "description": "Evaluation for initial synopsis presentation",
        "component_type": "project",
        "criteria": [
            {
                "name": "Literature Review",
                "description": "Depth of literature analysis",
                "max_marks": 10,
                "co_id": course1["co"],
                "bloom": "k2",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Exhaustive review"},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Good review"},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Basic review"},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Inadequate review"}
                ]
            },
            {
                "name": "Technical Design",
                "description": "System architecture design",
                "max_marks": 20,
                "co_id": course1["co"],
                "bloom": "k3"
            }
        ]
    }
    resp = await client.post("/rubrics", json=payload)
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["name"] == "Project Proposal Rubric"
    assert data["component_type"] == "project"
    assert len(data["criteria"]) == 2
    assert data["criteria"][0]["name"] == "Literature Review"
    assert data["criteria"][0]["performance_levels"] is not None
    assert len(data["criteria"][0]["performance_levels"]) == 4

    # List rubrics with filter
    listing_resp = await client.get("/rubrics?component_type=project")
    assert listing_resp.status_code == 200
    assert len(listing_resp.json()) == 1
    assert listing_resp.json()[0]["name"] == "Project Proposal Rubric"

    # List rubrics with non-matching filter
    empty_resp = await client.get("/rubrics?component_type=viva")
    assert empty_resp.status_code == 200
    assert len(empty_resp.json()) == 0


async def test_default_templates_and_instantiation(client, seed, course1):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})

    # 1. Fetch default templates
    defaults_resp = await client.get("/rubrics/templates/defaults")
    assert defaults_resp.status_code == 200
    defaults = defaults_resp.json()
    types = {d["component_type"] for d in defaults}
    assert {"lab", "project", "seminar", "internship", "viva"}.issubset(types)

    # 2. Instantiate a Lab template for course1
    inst_resp = await client.post("/rubrics/from-template", json={
        "component_type": "lab",
        "course_id": course1["course"],
        "custom_name": "Operating Systems Practical Rubric"
    })
    assert inst_resp.status_code == 201, inst_resp.text
    lab_rubric = inst_resp.json()
    assert lab_rubric["name"] == "Operating Systems Practical Rubric"
    assert lab_rubric["component_type"] == "lab"
    assert len(lab_rubric["criteria"]) == 4
    # Check that performance levels exist on the instantiated criteria
    assert lab_rubric["criteria"][0]["performance_levels"] is not None
    assert len(lab_rubric["criteria"][0]["performance_levels"]) == 4


async def test_create_assessment_with_rubric_auto_populates_questions(client, seed, course1):
    # Log in
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})

    # Create Rubric
    rub_payload = {
        "name": "Seminar Evaluation",
        "component_type": "seminar",
        "criteria": [
            {
                "name": "Communication",
                "max_marks": 10,
                "co_id": course1["co"],
                "bloom": "k2",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Superb delivery"},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Good delivery"},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Acceptable"},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Poor"}
                ]
            }
        ]
    }
    rub_resp = await client.post("/rubrics", json=rub_payload)
    assert rub_resp.status_code == 201, rub_resp.text
    rubric_id = rub_resp.json()["id"]

    # Create Assessment referencing the rubric
    asm_payload = {
        "kind": "assignment",
        "name": "Final Synopsis Presentation",
        "term": "2026-Odd",
        "rubric_id": rubric_id
    }
    asm_resp = await client.post(f"/courses/{course1['course']}/assessments", json=asm_payload)
    assert asm_resp.status_code == 201, asm_resp.text
    asm = asm_resp.json()
    asm_id = asm["id"]
    assert asm["component_type"] == "seminar"

    # Verify that Question records were auto-populated based on the rubric criteria
    q_resp = await client.get(f"/assessments/{asm_id}/questions")
    assert q_resp.status_code == 200, q_resp.text
    questions = q_resp.json()
    assert len(questions) == 1
    assert questions[0]["number"] == "Communication"
    assert questions[0]["max_marks"] == 10
    assert questions[0]["co_id"] == course1["co"]
    assert questions[0]["bloom"] == "k2"

    # Verify Rubric Evaluation Grid endpoint
    grid_resp = await client.get(f"/assessments/{asm_id}/rubric-grid")
    assert grid_resp.status_code == 200, grid_resp.text
    grid = grid_resp.json()
    assert grid["assessment_id"] == asm_id
    assert grid["component_type"] == "seminar"
    assert grid["rubric_name"] == "Seminar Evaluation"
    assert len(grid["criteria"]) == 1
    assert grid["criteria"][0]["name"] == "Communication"
    assert len(grid["criteria"][0]["performance_levels"]) == 4


async def test_rubric_scoring_feeds_into_co_attainment(client, seed, reg1, course1):
    # Enroll a student and score them using the rubric criteria
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})

    # 1. Create a student under reg1
    stu_resp = await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26CS001", "name": "Alice"})
    assert stu_resp.status_code == 201, stu_resp.text
    student_id = stu_resp.json()["id"]

    # 2. Enroll student in course1
    enr_resp = await client.post(f"/courses/{course1['course']}/enrollments", json={
        "student_id": student_id,
        "term": "2026-Odd"
    })
    assert enr_resp.status_code in (200, 201), enr_resp.text

    # 3. Create rubric and assessment
    inst_resp = await client.post("/rubrics/from-template", json={
        "component_type": "project",
        "course_id": course1["course"],
        "custom_name": "Design Project Phase 1"
    })
    assert inst_resp.status_code == 201, inst_resp.text
    rubric_id = inst_resp.json()["id"]

    asm_resp = await client.post(f"/courses/{course1['course']}/assessments", json={
        "kind": "assignment",
        "name": "Design Project Milestone 1",
        "term": "2026-Odd",
        "rubric_id": rubric_id
    })
    assert asm_resp.status_code == 201, asm_resp.text
    asm_id = asm_resp.json()["id"]

    # Get questions
    questions = (await client.get(f"/assessments/{asm_id}/questions")).json()
    assert len(questions) > 0

    # 4. Score student on rubric questions (80% on each criterion)
    marks_items = [
        {"question_id": q["id"], "student_id": student_id, "marks": q["max_marks"] * 0.8}
        for q in questions
    ]
    save_resp = await client.post(f"/assessments/{asm_id}/marks", json={"items": marks_items})
    assert save_resp.status_code == 200, save_resp.text

    # 5. Check Rubric Grid reflects marks
    grid_resp = await client.get(f"/assessments/{asm_id}/rubric-grid")
    assert grid_resp.status_code == 200
    grid = grid_resp.json()
    assert len(grid["marks"]) == len(questions)
    for m in grid["marks"]:
        assert m["level"] in (3, 4)  # 80% is proficient/exemplary

    # 6. Verify Direct Attainment engine includes these practical/rubric marks!
    att_resp = await client.get(f"/courses/{course1['course']}/attainment?term=2026-Odd")
    assert att_resp.status_code == 200, att_resp.text
    attainments = att_resp.json()
    target_co = next((a for a in attainments if a["co_id"] == course1["co"]), None)
    assert target_co is not None
    # With 80% marks scored, student clears threshold (>=60%), so internal_pct is 100% and level is 3
    assert target_co["students_internal"] >= 1
    assert target_co["internal_pct"] == 100.0
    assert target_co["internal_level"] == 3.0


async def test_rubrics_cross_tenant_isolation(client, seed, course1):
    # Login as tenant 1
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    r1_resp = await client.post("/rubrics", json={
        "name": "Tenant 1 Viva",
        "component_type": "viva",
        "criteria": [
            {"name": "Fundamentals", "max_marks": 20, "co_id": course1["co"], "bloom": "k2"}
        ]
    })
    assert r1_resp.status_code == 201
    r1_id = r1_resp.json()["id"]

    # Login as tenant 2
    await client.post("/auth/login", json={"email": seed["iqac2"], "password": "pw"})
    # Tenant 2 should not see Tenant 1's rubric
    t2_list = (await client.get("/rubrics")).json()
    assert not any(r["id"] == r1_id for r in t2_list)

    # Tenant 2 cannot delete Tenant 1's rubric
    del_resp = await client.delete(f"/rubrics/{r1_id}")
    assert del_resp.status_code == 404
