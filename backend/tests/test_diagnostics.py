import pytest
from app.enums import Bloom, Role
from app.models import User
from app.security import hash_password


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _setup_course_marks(client, reg, course_id, co_id):
    """Setup student, assessment, question, and low mark (<40%)."""
    sid = (
        await client.post(
            f"/regulations/{reg}/students",
            json={"roll_no": "24CS001", "name": "Deepa"},
        )
    ).json()["id"]

    await client.post(
        f"/courses/{course_id}/enrollments",
        json={"student_id": sid, "term": "2024-ODD"},
    )

    aid = (
        await client.post(
            f"/courses/{course_id}/assessments",
            json={"kind": "internal_test", "name": "CAT1", "term": "2024-ODD"},
        )
    ).json()["id"]

    qid = (
        await client.post(
            f"/assessments/{aid}/questions",
            json={"co_id": co_id, "number": "1", "max_marks": 10, "bloom": "k3"},
        )
    ).json()["id"]

    # Student scores 3/10 (30% -> <40% At-Risk)
    await client.post(
        f"/assessments/{aid}/marks",
        json={"items": [{"question_id": qid, "student_id": sid, "marks": 3.0}]},
    )

    return sid, aid, qid


@pytest.mark.asyncio
async def test_heatmap_and_remediation_endpoints(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup_course_marks(
        client, reg1["regulation"], course1["course"], course1["co"]
    )

    # Fetch Heatmap
    r_heatmap = await client.get(f"/courses/{course1['course']}/diagnostics/heatmap")
    assert r_heatmap.status_code == 200, r_heatmap.text
    data = r_heatmap.json()
    assert data["course_id"] == course1["course"]
    assert data["at_risk_count"] == 1
    assert data["at_risk_students"][0]["student_id"] == sid
    assert data["at_risk_students"][0]["overall_pct"] == 30.0

    # Generate Remediation Plan
    r_rem = await client.post(f"/courses/{course1['course']}/remediation/generate")
    assert r_rem.status_code == 200, r_rem.text
    rem_data = r_rem.json()
    assert "teacher_action_plan" in rem_data
    assert "student_study_topics" in rem_data
    assert "student_practice_questions" in rem_data

    # Check Student Progress
    r_prog = await client.get(f"/students/{sid}/progress")
    assert r_prog.status_code == 200, r_prog.text
    prog_data = r_prog.json()
    assert prog_data["student_id"] == sid
    assert len(prog_data["terms"]) == 1
    assert prog_data["terms"][0]["term"] == "2024-ODD"
