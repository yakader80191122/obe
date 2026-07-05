import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_download_report(client, reg1):
    await login(client, "iqac@alpha.edu")
    r = await client.get(f"/regulations/{reg1['regulation']}/reports/attainment.xlsx")
    assert r.status_code == 200, r.text
    assert r.content[:2] == b"PK"   # xlsx is a zip
    assert "attachment" in r.headers.get("content-disposition", "")
    assert "spreadsheetml" in r.headers.get("content-type", "")


@pytest.mark.asyncio
async def test_report_cross_tenant_404(client, reg1, seed):
    await login(client, "iqac@beta.edu")   # tenant 2
    r = await client.get(f"/regulations/{reg1['regulation']}/reports/attainment.xlsx")
    assert r.status_code == 404
