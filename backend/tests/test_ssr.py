import pytest
import pytest_asyncio
import json
from httpx import ASGITransport, AsyncClient

from app.agent.llm import get_llm_client
from tests.conftest import login

class _FakeLLMClient:
    async def complete_json_raw(self, system: str, user: str) -> tuple[str, str]:
        return json.dumps({
            "draft": "# NAAC SSR Self-Study Narrative\n\nThis is a mock draft for Criterion 2."
        }), "mock-provider"

@pytest_asyncio.fixture
async def mock_ssr_client(app_with_db):
    transport = ASGITransport(app=app_with_db)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c

@pytest.mark.asyncio
async def test_course_notes_crud(mock_ssr_client, seed, reg1, course1):
    await login(mock_ssr_client, seed["iqac1"])
    course_id = course1["course"]

    # 1. Create a course note
    res = await mock_ssr_client.post(
        f"/courses/{course_id}/notes",
        json={
            "term": "2025-2026-SEM1",
            "note_type": "attainment_reflection",
            "content": "Course attainment targets were successfully met due to remedial tutorials."
        }
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["term"] == "2025-2026-SEM1"
    assert data["content"] == "Course attainment targets were successfully met due to remedial tutorials."
    assert data["author_email"] == "iqac@alpha.edu"

    # 2. Get list of course notes
    res = await mock_ssr_client.get(f"/courses/{course_id}/notes")
    assert res.status_code == 200
    notes = res.json()
    assert len(notes) == 1
    assert notes[0]["content"] == "Course attainment targets were successfully met due to remedial tutorials."


@pytest.mark.asyncio
async def test_ssr_generation_success(mock_ssr_client, seed, reg1, course1, app_with_db):
    app_with_db.dependency_overrides[get_llm_client] = lambda: _FakeLLMClient()

    await login(mock_ssr_client, seed["iqac1"])
    regulation_id = reg1["regulation"]
    course_id = course1["course"]

    # Post a note first to verify it gets integrated
    await mock_ssr_client.post(
        f"/courses/{course_id}/notes",
        json={
            "term": "2025-2026-SEM1",
            "note_type": "attainment_reflection",
            "content": "Attainment was strong."
        }
    )

    # Call ssr-draft
    res = await mock_ssr_client.post(
        f"/regulations/{regulation_id}/ssr-draft",
        json={
            "criteria": "criterion_2_6",
            "academic_years": ["2025-2026"],
            "additional_guidance": "Focus on our tutorial programs"
        }
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert "# NAAC SSR Self-Study Narrative" in data["draft"]
