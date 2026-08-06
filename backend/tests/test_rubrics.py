import pytest

async def test_create_and_list_rubrics(client, seed, course1):
    # Log in as HOD/IQAC
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})

    # Create a rubric template
    payload = {
        "name": "Project Proposal Rubric",
        "description": "Evaluation for initial synopsis presentation",
        "criteria": [
            {
                "name": "Literature Review",
                "description": "Depth of literature analysis",
                "max_marks": 10,
                "co_id": course1["co"],
                "bloom": "k2"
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
    assert len(data["criteria"]) == 2
    assert data["criteria"][0]["name"] == "Literature Review"

    # List rubrics
    listing_resp = await client.get("/rubrics")
    assert listing_resp.status_code == 200
    assert len(listing_resp.json()) == 1
    assert listing_resp.json()[0]["name"] == "Project Proposal Rubric"


async def test_create_assessment_with_rubric_auto_populates_questions(client, seed, course1):
    # Log in
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})

    # Create Rubric
    rub_payload = {
        "name": "Seminar Evaluation",
        "criteria": [
            {
                "name": "Communication",
                "max_marks": 10,
                "co_id": course1["co"],
                "bloom": "k2"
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
    asm_id = asm_resp.json()["id"]

    # Verify that Question records were auto-populated based on the rubric criteria
    q_resp = await client.get(f"/assessments/{asm_id}/questions")
    assert q_resp.status_code == 200, q_resp.text
    questions = q_resp.json()
    assert len(questions) == 1
    assert questions[0]["number"] == "Communication"
    assert questions[0]["max_marks"] == 10
    assert questions[0]["co_id"] == course1["co"]
    assert questions[0]["bloom"] == "k2"
