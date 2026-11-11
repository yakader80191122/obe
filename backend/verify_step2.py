import asyncio
import httpx

BASE_URL = "http://localhost:8000"

async def verify_step2():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=10.0) as client:
        print("[1] Logging in with iqac@obe.com / iq...")
        login_res = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        assert login_res.status_code == 200, f"Login failed: {login_res.text}"
        client.cookies.update(login_res.cookies)
        print("    -> Successfully authenticated as IQAC Admin.")

        print("[2] Fetching programs to find UG and PG regulations...")
        ug_progs = (await client.get("/org/programs?level=UG")).json()
        pg_progs = (await client.get("/org/programs?level=PG")).json()
        assert len(ug_progs) > 0, "No UG program found"
        assert len(pg_progs) > 0, "No PG program found"
        
        ug_prog = ug_progs[0]
        pg_prog = pg_progs[0]
        print(f"    -> UG Program: {ug_prog['name']}, Level: {ug_prog['level']}")
        print(f"    -> PG Program: {pg_prog['name']}, Level: {pg_prog['level']}")

        ug_regs = (await client.get(f"/org/regulations?program_id={ug_prog['id']}")).json()
        pg_regs = (await client.get(f"/org/regulations?program_id={pg_prog['id']}")).json()
        assert len(ug_regs) > 0, "No UG regulation found"
        assert len(pg_regs) > 0, "No PG regulation found"

        ug_reg = ug_regs[0]
        pg_reg = pg_regs[0]
        print(f"    -> UG Regulation: {ug_reg['code']} (ID: {ug_reg['id']})")
        print(f"    -> PG Regulation: {pg_reg['code']} (ID: {pg_reg['id']})")

        print("[3] Testing Mission statements endpoint on UG Regulation...")
        m_res = await client.get(f"/regulations/{ug_reg['id']}/missions")
        print(f"    -> Status: {m_res.status_code}, Body: {m_res.text[:200]}")
        assert m_res.status_code == 200, f"Missions endpoint returned {m_res.status_code}"
        ug_missions = m_res.json()
        print(f"    -> Dept Mission: {ug_missions['department_mission']}")
        print(f"    -> Parsed Statements: {[m['code'] for m in ug_missions['parsed_statements']]}")
        assert len(ug_missions["parsed_statements"]) > 0, "Expected at least 1 parsed mission statement"

        print("[4] Loading 1-Click NBA UG PEO Template...")
        ug_peos = (await client.post(f"/regulations/{ug_reg['id']}/peos/template", json={"level": "UG"})).json()
        print(f"    -> Created {len(ug_peos)} UG PEOs: {[p['code'] for p in ug_peos]}")
        assert len(ug_peos) >= 4, f"Expected 4 UG PEOs, got {len(ug_peos)}"
        assert any(p["code"] == "PEO1" for p in ug_peos)

        print("[5] Loading 1-Click NBA PG PEO Template...")
        pg_peos = (await client.post(f"/regulations/{pg_reg['id']}/peos/template", json={"level": "PG"})).json()
        print(f"    -> Created {len(pg_peos)} PG PEOs: {[p['code'] for p in pg_peos]}")
        assert len(pg_peos) >= 3, f"Expected 3 PG PEOs, got {len(pg_peos)}"
        assert "Research" in pg_peos[0]["statement"] or "Mastery" in pg_peos[0]["statement"], "PG PEO1 should be research-focused"

        print("[6] Testing PEO statement update...")
        peo1 = ug_peos[0]
        updated_stmt = peo1["statement"] + " [Updated with NBA SAR 2026 criteria]"
        upd_res = await client.put(f"/regulations/{ug_reg['id']}/peos/{peo1['id']}", json={"statement": updated_stmt})
        assert upd_res.status_code == 200, f"Update failed: {upd_res.text}"
        assert upd_res.json()["statement"] == updated_stmt
        print("    -> PEO update succeeded.")

        print("[7] Testing Mission <-> PEO Consistency Correlation Matrix (NBA Criterion 1.5)...")
        # Map PEO1 -> M1 with weight 3 (Substantial)
        m1_code = ug_missions["parsed_statements"][0]["code"]
        map1 = await client.post(f"/regulations/{ug_reg['id']}/peo-mission-map", json={
            "peo_id": peo1["id"],
            "mission_code": m1_code,
            "weight": 3,
            "rationale": "High correlation: Technical foundations directly serve the educational mission."
        })
        assert map1.status_code == 200, f"Mapping failed: {map1.text}"
        print(f"    -> Mapped {peo1['code']} to {m1_code} with weight 3.")

        # Map PEO2 -> M1 with weight 2 (Moderate)
        peo2 = ug_peos[1]
        map2 = await client.post(f"/regulations/{ug_reg['id']}/peo-mission-map", json={
            "peo_id": peo2["id"],
            "mission_code": m1_code,
            "weight": 2,
            "rationale": "Moderate correlation: Higher studies align with continuous learning mission."
        })
        assert map2.status_code == 200, f"Mapping failed: {map2.text}"
        print(f"    -> Mapped {peo2['code']} to {m1_code} with weight 2.")

        print("[8] Verifying Mission-PEO Map Listing...")
        peo_maps = (await client.get(f"/regulations/{ug_reg['id']}/peo-mission-map")).json()
        print(f"    -> Found {len(peo_maps)} active mission mappings.")
        assert len(peo_maps) >= 2, "Expected at least 2 mappings"
        assert any(m["peo_id"] == peo1["id"] and m["weight"] == 3 for m in peo_maps)

        print("[9] Testing mapping deletion...")
        del_map = await client.delete(f"/regulations/{ug_reg['id']}/peo-mission-map/{peo2['id']}/{m1_code}")
        assert del_map.status_code == 204, f"Delete map failed: {del_map.status_code}"
        peo_maps_after = (await client.get(f"/regulations/{ug_reg['id']}/peo-mission-map")).json()
        assert not any(m["peo_id"] == peo2["id"] for m in peo_maps_after)
        print("    -> Successfully deleted mapping.")

        print("[10] Testing custom PEO add and delete...")
        custom_peo = (await client.post(f"/regulations/{ug_reg['id']}/peos", json={
            "code": "PEO99",
            "statement": "Temporary PEO for testing deletion lifecycle."
        })).json()
        assert custom_peo["code"] == "PEO99"
        del_peo_res = await client.delete(f"/regulations/{ug_reg['id']}/peos/{custom_peo['id']}")
        assert del_peo_res.status_code == 204
        print("    -> Custom PEO lifecycle verified.")

        print("\n>>> ALL PHASE 2 BACKEND VERIFICATIONS PASSED SUCCESSFULLY! <<<\n")

if __name__ == "__main__":
    asyncio.run(verify_step2())
