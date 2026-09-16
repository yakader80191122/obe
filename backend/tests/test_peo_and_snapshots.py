import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.engine.attainment import peo_rollup
from app.models import PEO, PO, POPEOMap, Regulation


from tests.conftest import login


def test_peo_rollup():
    # None empty
    assert peo_rollup([]) is None
    assert peo_rollup([None, None]) is None

    # Rollup average of mapped PO direct levels: [2.0, 3.0] -> 2.5
    assert peo_rollup([2.0, 3.0]) == 2.5
    assert peo_rollup([1.0, 2.0, 3.0]) == 2.0


@pytest.mark.anyio
async def test_peo_attainment_api(client: AsyncClient, seed: dict, reg1: dict):
    await login(client, seed["iqac1"])
    reg_id = reg1["regulation"]
    resp = await client.get(f"/regulations/{reg_id}/peo-attainment")
    assert resp.status_code == 200
    data = resp.json()
    assert "peos" in data


@pytest.mark.anyio
async def test_snapshots_and_trends_api(client: AsyncClient, seed: dict, reg1: dict):
    await login(client, seed["iqac1"])
    reg_id = reg1["regulation"]
    # Freeze a snapshot for 2025-2026
    resp = await client.post(
        f"/regulations/{reg_id}/snapshots",
        json={"academic_year": "2025-2026"},
    )
    assert resp.status_code == 200
    snaps = resp.json()
    assert len(snaps) >= 1
    assert snaps[0]["academic_year"] == "2025-2026"

    # Query snapshots
    resp_list = await client.get(f"/regulations/{reg_id}/snapshots")
    assert resp_list.status_code == 200
    assert len(resp_list.json()) >= 1

    # Query YoY trends
    resp_trends = await client.get(f"/regulations/{reg_id}/trends")
    assert resp_trends.status_code == 200
    trends = resp_trends.json()
    assert "trends" in trends
