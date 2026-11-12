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


@pytest.mark.asyncio
async def test_college_default_inheritance_override_and_reset(client, reg1, course1, session_factory):
    from app.enums import AssessmentKind, Bloom, CoursePart
    from app.models import Assessment, CO, Course, Mark, Question, Student

    await login(client, "iqac@alpha.edu")

    # 1. Set College-wide Default to 20:80 Continuous Average (e.g. Engineering stream standard)
    r_def = await client.put(
        "/attainment/default-config",
        json={
            "method": "average",
            "direct_scale": "continuous",
            "internal_weight": 0.2,
            "external_weight": 0.8,
        },
    )
    assert r_def.status_code == 200, r_def.text
    assert r_def.json()["config_source"] == "college_default"

    r_def_get = await client.get("/attainment/default-config")
    assert r_def_get.status_code == 200
    assert r_def_get.json()["internal_weight"] == 0.2

    # 2. Uncustomized reg1 inherits College Default automatically
    r_reg1 = await client.get(f"/regulations/{reg1['regulation']}/attainment-config")
    assert r_reg1.status_code == 200
    assert r_reg1.json()["config_source"] == "college_default"
    assert r_reg1.json()["internal_weight"] == 0.2
    assert r_reg1.json()["external_weight"] == 0.8

    # 3. Create a second regulation (e.g. B.Com R2026) and set a per-regulation 40:60 override
    r_reg2_create = await client.post(
        "/org/regulations",
        json={"program_id": reg1["program"], "code": "R2026-BCOM", "year": 2026},
    )
    assert r_reg2_create.status_code == 201, r_reg2_create.text
    reg2_id = r_reg2_create.json()["id"]

    r_reg2_put = await client.put(
        f"/regulations/{reg2_id}/attainment-config",
        json={
            "method": "average",
            "direct_scale": "continuous",
            "internal_weight": 0.4,
            "external_weight": 0.6,
        },
    )
    assert r_reg2_put.status_code == 200, r_reg2_put.text
    assert r_reg2_put.json()["config_source"] == "regulation_override"
    assert r_reg2_put.json()["internal_weight"] == 0.4

    # reg1 stays on college_default (20:80)
    assert (await client.get(f"/regulations/{reg1['regulation']}/attainment-config")).json()["config_source"] == "college_default"

    # 4. Seed identical marks (80% CIE, 50% SEE) in one course per regulation and compare attainment:
    #    Under 20:80 -> 0.2*80 + 0.8*50 = 56.0% (level = 1.68)
    #    Under 40:60 -> 0.4*80 + 0.6*50 = 62.0% (level = 1.86)
    async with session_factory() as s:
        stu1 = Student(regulation_id=reg1["regulation"], roll_no="2026001", name="Eng Student", tenant_id=reg1["tenant"])
        stu2 = Student(regulation_id=reg2_id, roll_no="2026002", name="Com Student", tenant_id=reg1["tenant"])
        s.add_all([stu1, stu2])
        await s.flush()

        c2 = Course(
            regulation_id=reg2_id,
            code="CM101",
            title="Financial Accounting",
            credits=4,
            part=CoursePart.PART_III,
            semester=1,
            tenant_id=reg1["tenant"],
        )
        s.add(c2)
        await s.flush()
        co2 = CO(
            course_id=c2.id,
            code="CO1",
            statement="Prepare trial balance",
            bloom=Bloom.K3,
            tenant_id=reg1["tenant"],
        )
        s.add(co2)
        await s.flush()

        for cid, co_id, stu in [(course1["course"], course1["co"], stu1), (c2.id, co2.id, stu2)]:
            a_ia = Assessment(
                course_id=cid, name="IA1", kind=AssessmentKind.INTERNAL_TEST,
                term="2026-27-ODD", tenant_id=reg1["tenant"],
            )
            a_ext = Assessment(
                course_id=cid, name="SEE", kind=AssessmentKind.END_SEM,
                term="2026-27-ODD", tenant_id=reg1["tenant"],
            )
            s.add_all([a_ia, a_ext])
            await s.flush()
            q_ia = Question(
                assessment_id=a_ia.id, number="Q1", max_marks=100, co_id=co_id,
                bloom=Bloom.K3, tenant_id=reg1["tenant"],
            )
            q_ext = Question(
                assessment_id=a_ext.id, number="Q1", max_marks=100, co_id=co_id,
                bloom=Bloom.K3, tenant_id=reg1["tenant"],
            )
            s.add_all([q_ia, q_ext])
            await s.flush()
            s.add_all([
                Mark(question_id=q_ia.id, student_id=stu.id, marks=80.0, tenant_id=reg1["tenant"]),
                Mark(question_id=q_ext.id, student_id=stu.id, marks=50.0, tenant_id=reg1["tenant"]),
            ])
        await s.commit()

    r_att1 = await client.get(f"/courses/{course1['course']}/attainment")
    r_att2 = await client.get(f"/courses/{c2.id}/attainment")
    assert r_att1.status_code == 200 and r_att2.status_code == 200
    assert r_att1.json()[0]["level"] == pytest.approx(1.68, abs=0.01)
    assert r_att2.json()[0]["level"] == pytest.approx(1.86, abs=0.01)

    # 5. Deleting the override reverts reg2 back to College Default (20:80 -> 1.68)
    r_del = await client.delete(f"/regulations/{reg2_id}/attainment-config")
    assert r_del.status_code == 200, r_del.text
    assert r_del.json()["config_source"] == "college_default"
    assert r_del.json()["internal_weight"] == 0.2
    r_att2_after = await client.get(f"/courses/{c2.id}/attainment")
    assert r_att2_after.json()[0]["level"] == pytest.approx(1.68, abs=0.01)
