import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.enums import Bloom, CoursePart, Role
from app.models import CO, Course
from tests.conftest import login


@pytest_asyncio.fixture
async def api_client(app_with_db):
    transport = ASGITransport(app=app_with_db)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


@pytest.mark.asyncio
async def test_survey_flow(api_client, reg1, session_factory):
    reg = reg1
    tid = reg["tenant"]


    # 1. Create a course and CO
    async with session_factory() as s:
        c = Course(
            regulation_id=reg["regulation"],
            code="CS501",
            title="Software Engineering",
            credits=3,
            part=CoursePart.PART_III,
            semester=5,
            tenant_id=tid,
        )
        s.add(c)
        await s.flush()
        co1 = CO(course_id=c.id, code="CO1", statement="Design patterns", bloom=Bloom.K3, tenant_id=tid)
        s.add(co1)
        await s.commit()
        course_id = c.id
        co1_id = co1.id

    # 2. Login as IQAC
    await login(api_client, "iqac@alpha.edu")

    # 3. Create a Survey
    payload = {
        "title": "CS501 Course Exit Survey",
        "description": "Rate your outcome achievement",
        "kind": "course_exit",
        "course_id": course_id,
        "questions": [
            {"prompt": "How well can you apply design patterns?", "co_id": co1_id, "order": 1}
        ]
    }
    resp = await api_client.post("/surveys", json=payload)
    assert resp.status_code == 201
    s_data = resp.json()
    survey_id = s_data["id"]
    assert s_data["title"] == "CS501 Course Exit Survey"
    assert len(s_data["questions"]) == 1
    q_id = s_data["questions"][0]["id"]

    # 4. List Surveys
    resp = await api_client.get(f"/surveys?course_id={course_id}")
    assert resp.status_code == 200
    surveys = resp.json()
    assert len(surveys) == 1
    assert surveys[0]["response_count"] == 0

    # 5. Submit Survey Responses (Public endpoint, no cookies needed)
    resp_payload = {
        "respondent_name": "Alice Student",
        "answers": [{"question_id": q_id, "score": 5}]
    }
    resp = await api_client.post(f"/surveys/{survey_id}/responses", json=resp_payload)
    assert resp.status_code == 201

    resp_payload2 = {
        "respondent_name": "Bob Student",
        "answers": [{"question_id": q_id, "score": 4}]
    }
    resp = await api_client.post(f"/surveys/{survey_id}/responses", json=resp_payload2)
    assert resp.status_code == 201

    # 6. Verify response count
    resp = await api_client.get(f"/surveys/{survey_id}")
    assert resp.status_code == 200
    assert resp.json()["response_count"] == 2

    # 7. Compute Course Indirect Attainment
    resp = await api_client.get(f"/courses/{course_id}/indirect-attainment")

    assert resp.status_code == 200
    attainment_list = resp.json()
    assert len(attainment_list) == 1
    co_att = attainment_list[0]
    assert co_att["code"] == "CO1"
    # Scores = [5, 4] -> mean = 4.5 -> metric % = 90% -> Level 3
    assert co_att["indirect_level"] == 3.0
    assert co_att["response_count"] == 2
