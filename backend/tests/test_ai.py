import pytest
import pytest_asyncio
import json
from httpx import ASGITransport, AsyncClient

from app.agent.llm import get_llm_client
from app.enums import Bloom
from tests.conftest import login

class _FakeLLMClient:
    def __init__(self, response_data: dict):
        self.response_data = response_data

    async def complete_json_raw(self, system: str, user: str) -> tuple[str, str]:
        return json.dumps(self.response_data), "mock-provider"

@pytest_asyncio.fixture
async def mock_ai_client(app_with_db):
    transport = ASGITransport(app=app_with_db)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c

@pytest.mark.asyncio
async def test_ai_smart_tag_text(mock_ai_client, seed, reg1, course1, app_with_db):
    # Mock LLM response for smart tagging
    mock_response = {
        "questions": [
            {
                "number": "1a",
                "text": "What is an operational system?",
                "max_marks": 2.0,
                "co_code": "CO1",
                "bloom": "k1"
            },
            {
                "number": "1b",
                "text": "Explain memory hierarchy.",
                "max_marks": 5.0,
                "co_code": "CO1",
                "bloom": "k2"
            }
        ]
    }
    app_with_db.dependency_overrides[get_llm_client] = lambda: _FakeLLMClient(mock_response)

    await login(mock_ai_client, seed["iqac1"])
    course_id = course1["course"]

    # Call smart-tag with plain text
    res = await mock_ai_client.post(
        f"/courses/{course_id}/ai/smart-tag",
        data={"paper_text": "Q1a: What is an operational system? Q1b: Explain memory hierarchy."}
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert len(data) == 2
    assert data[0]["number"] == "1a"
    assert data[0]["co_id"] == course1["co"]
    assert data[0]["bloom"] == "k1"
    assert data[1]["number"] == "1b"
    assert data[1]["max_marks"] == 5.0
    assert data[1]["bloom"] == "k2"


@pytest.mark.asyncio
async def test_ai_generate_questions(mock_ai_client, seed, reg1, course1, app_with_db):
    # Mock LLM response for generating questions
    mock_response = {
        "questions": [
            {
                "text": "Generated MCQ question statement?",
                "bloom": "k3",
                "max_marks": 2.0,
                "mcq": {
                    "options": ["Opt A", "Opt B", "Opt C", "Opt D"],
                    "correct_choice": "C",
                    "explanation": "Correct choice is C because of logic."
                }
            }
        ]
    }
    app_with_db.dependency_overrides[get_llm_client] = lambda: _FakeLLMClient(mock_response)

    await login(mock_ai_client, seed["iqac1"])
    course_id = course1["course"]
    co_id = course1["co"]

    # Call generate-questions
    res = await mock_ai_client.post(
        f"/courses/{course_id}/ai/generate-questions",
        json={
            "co_id": co_id,
            "bloom": "k3",
            "type": "mcq",
            "difficulty": "medium",
            "count": 1
        }
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert len(data) == 1
    assert data[0]["text"] == "Generated MCQ question statement?"
    assert data[0]["bloom"] == "k3"
    assert data[0]["mcq"]["correct_choice"] == "C"
    assert len(data[0]["mcq"]["options"]) == 4
