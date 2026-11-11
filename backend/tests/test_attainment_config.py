import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_get_config_returns_defaults_when_unset(client, reg1):
    await login(client, "iqac@alpha.edu")
    r = await client.get(f"/regulations/{reg1['regulation']}/attainment-config")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["regulation_id"] == reg1["regulation"]
    assert body["target_pct"] == 60.0
    assert body["method"] == "band"
    assert body["l3_min"] == 70.0


@pytest.mark.asyncio
async def test_put_creates_then_updates(client, reg1):
    await login(client, "iqac@alpha.edu")
    url = f"/regulations/{reg1['regulation']}/attainment-config"
    r = await client.put(url, json={"target_pct": 55, "method": "average", "l1_min": 40,
                                    "l2_min": 55, "l3_min": 75, "internal_weight": 0.3,
                                    "external_weight": 0.7, "direct_weight": 1.0,
                                    "indirect_weight": 0.0})
    assert r.status_code == 200, r.text
    assert r.json()["method"] == "average"
    # second PUT updates in place (no duplicate row)
    r2 = await client.put(url, json={**r.json(), "target_pct": 65})
    assert r2.status_code == 200
    assert r2.json()["target_pct"] == 65.0
    r3 = await client.get(url)
    assert r3.json()["target_pct"] == 65.0


@pytest.mark.asyncio
async def test_put_rejects_inverted_bands(client, reg1):
    await login(client, "iqac@alpha.edu")
    r = await client.put(f"/regulations/{reg1['regulation']}/attainment-config",
                         json={"l1_min": 70, "l2_min": 60, "l3_min": 50})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_config_cross_tenant_404(client, reg1, session_factory, seed):
    # tenant 2 (Beta) cannot touch tenant 1's regulation
    await login(client, "iqac@beta.edu")
    r = await client.get(f"/regulations/{reg1['regulation']}/attainment-config")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_faculty_cannot_write_config(client, reg1, session_factory, seed):
    from app.enums import Role
    from app.models import User
    from app.security import hash_password
    async with session_factory() as s:
        s.add(User(email="fac@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"]))
        await s.commit()
    await login(client, "fac@alpha.edu")
    # faculty may READ
    assert (await client.get(f"/regulations/{reg1['regulation']}/attainment-config")).status_code == 200
    # but not WRITE
    r = await client.put(f"/regulations/{reg1['regulation']}/attainment-config", json={"target_pct": 50})
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_get_config_default_includes_target_level(client, reg1):
    await login(client, "iqac@alpha.edu")
    r = await client.get(f"/regulations/{reg1['regulation']}/attainment-config")
    assert r.status_code == 200, r.text
    assert r.json()["target_level"] == 2.0


@pytest.mark.asyncio
async def test_put_config_roundtrips_target_level(client, reg1):
    await login(client, "iqac@alpha.edu")
    url = f"/regulations/{reg1['regulation']}/attainment-config"
    r = await client.put(url, json={"target_level": 2.5})
    assert r.status_code == 200, r.text
    assert r.json()["target_level"] == 2.5
    assert (await client.get(url)).json()["target_level"] == 2.5


@pytest.mark.asyncio
async def test_put_config_rejects_out_of_range_target_level(client, reg1):
    await login(client, "iqac@alpha.edu")
    r = await client.put(f"/regulations/{reg1['regulation']}/attainment-config",
                         json={"target_level": 4})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_custom_formulas_and_presets_roundtrip(client, reg1):
    await login(client, "iqac@alpha.edu")
    r_presets = await client.get("/attainment/formula-presets")
    assert r_presets.status_code == 200
    keys = {p["key"] for p in r_presets.json()}
    assert {"nba_default", "continuous_proportional", "nba_scaled_po", "credit_weighted_40_60"} <= keys

    url = f"/regulations/{reg1['regulation']}/attainment-config"
    r_save = await client.put(
        url,
        json={
            "direct_scale": "continuous",
            "po_formula": "nba_scaled",
            "po_direct_weight": 0.7,
            "po_indirect_weight": 0.3,
            "indirect_method": "linear_mean",
            "indirect_likert_max": 4,
            "indirect_min_rating": 3,
        },
    )
    assert r_save.status_code == 200, r_save.text
    saved = r_save.json()
    assert saved["direct_scale"] == "continuous"
    assert saved["po_formula"] == "nba_scaled"
    assert saved["po_direct_weight"] == 0.7
    assert saved["po_indirect_weight"] == 0.3
    assert saved["indirect_method"] == "linear_mean"
    assert saved["indirect_likert_max"] == 4
    assert saved["indirect_min_rating"] == 3
