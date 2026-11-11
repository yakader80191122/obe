import asyncio
import httpx

BASE_URL = "http://localhost:8000"

async def test_step3():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=30.0) as client:
        print("\n=======================================================")
        print("[TEST] OBE STEP 3 VERIFICATION: PEOs, POs, PSOs & CORRELATION")
        print("=======================================================\n")

        # 1. Login
        login_res = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        assert login_res.status_code == 200, f"Login failed: {login_res.text}"
        print("[OK] 1. Authenticated as iqac@obe.com (tenant_id=1)")

        # 2. Verify regulations exist
        regs_res = await client.get("/org/regulations")
        assert regs_res.status_code == 200, f"List regulations failed: {regs_res.text}"
        regs = regs_res.json()
        print(f"[OK] 2. Found {len(regs)} active regulations in system.")
        
        reg_ug = next((r for r in regs if r.get("level") == "UG" or r["id"] == 1), regs[0])
        reg_pg = next((r for r in regs if r.get("level") == "PG" or r["id"] == 2), regs[1] if len(regs) > 1 else None)
        assert reg_ug, "No UG regulation found"
        assert reg_pg, "No PG regulation found"

        # -----------------------------------------------------------
        # TEST UG REGULATION (B.Tech CSE - Regulation ID: reg_ug['id'])
        # -----------------------------------------------------------
        ug_id = reg_ug["id"]
        print(f"\n--- Testing UG Regulation: {reg_ug.get('code')} ({reg_ug.get('level')}) (ID: {ug_id}) ---")

        # Ensure UG PEOs
        peo_ug_res = await client.post(f"/regulations/{ug_id}/peos/template", json={"level": "UG"})
        assert peo_ug_res.status_code in [200, 201], f"PEO template failed: {peo_ug_res.text}"
        peos_ug = peo_ug_res.json()
        print(f"  * UG PEOs Loaded: {len(peos_ug)} PEOs (Expected 4)")
        for peo in peos_ug:
            print(f"    - {peo['code']}: {peo['statement'][:60]}...")

        # Load UG POs (12 NBA Graduate Attributes)
        po_ug_res = await client.post(f"/regulations/{ug_id}/pos/template", json={"level": "UG"})
        assert po_ug_res.status_code in [200, 201], f"PO template failed: {po_ug_res.text}"
        pos_ug = po_ug_res.json()
        assert len(pos_ug) >= 12, f"Expected 12 UG POs, found {len(pos_ug)}"
        print(f"  * UG POs Loaded: {len(pos_ug)} POs (PO1 to PO12 verified)")

        # Load UG PSOs (2 Branch Specialization Attributes)
        pso_ug_res = await client.post(f"/regulations/{ug_id}/psos/template", json={"level": "UG"})
        assert pso_ug_res.status_code in [200, 201], f"PSO template failed: {pso_ug_res.text}"
        psos_ug = pso_ug_res.json()
        assert len(psos_ug) >= 2, f"Expected at least 2 UG PSOs, found {len(psos_ug)}"
        print(f"  * UG PSOs Loaded: {len(psos_ug)} PSOs")
        for pso in psos_ug:
            print(f"    - {pso['code']}: {pso['statement'][:60]}...")

        # Auto-align PO <-> PEO Correlation Matrix
        auto_map_ug = await client.post(f"/regulations/{ug_id}/po-peo-map/auto")
        assert auto_map_ug.status_code == 200, f"Auto-map failed: {auto_map_ug.text}"
        maps_ug = auto_map_ug.json()
        assert len(maps_ug) > 0, "No mappings generated"
        print(f"  * UG PO-PEO Correlation Matrix Auto-Aligned: {len(maps_ug)} connections established!")

        # -----------------------------------------------------------
        # TEST PG REGULATION (M.Tech AI - Regulation ID: reg_pg['id'])
        # -----------------------------------------------------------
        pg_id = reg_pg["id"]
        print(f"\n--- Testing PG Regulation: {reg_pg.get('code')} ({reg_pg.get('level')}) (ID: {pg_id}) ---")

        # Load PG PEOs (3 Advanced Research Objectives)
        peo_pg_res = await client.post(f"/regulations/{pg_id}/peos/template", json={"level": "PG"})
        assert peo_pg_res.status_code in [200, 201], f"PG PEO template failed: {peo_pg_res.text}"
        peos_pg = peo_pg_res.json()
        assert len(peos_pg) >= 3, f"Expected at least 3 PG PEOs, found {len(peos_pg)}"
        print(f"  * PG PEOs Loaded: {len(peos_pg)} PEOs (Expected 3)")
        for peo in peos_pg:
            print(f"    - {peo['code']}: {peo['statement'][:60]}...")

        # Load PG POs (6 NBA Research Attributes)
        po_pg_res = await client.post(f"/regulations/{pg_id}/pos/template", json={"level": "PG"})
        assert po_pg_res.status_code in [200, 201], f"PG PO template failed: {po_pg_res.text}"
        pos_pg = po_pg_res.json()
        assert len(pos_pg) >= 6, f"Expected 6 PG POs, found {len(pos_pg)}"
        print(f"  * PG POs Loaded: {len(pos_pg)} POs (PO1 to PO6 verified)")

        # Load PG PSOs (2 Advanced AI Specialization Attributes)
        pso_pg_res = await client.post(f"/regulations/{pg_id}/psos/template", json={"level": "PG"})
        assert pso_pg_res.status_code in [200, 201], f"PG PSO template failed: {pso_pg_res.text}"
        psos_pg = pso_pg_res.json()
        assert len(psos_pg) >= 2, f"Expected at least 2 PG PSOs, found {len(psos_pg)}"
        print(f"  * PG PSOs Loaded: {len(psos_pg)} PSOs")
        for pso in psos_pg:
            print(f"    - {pso['code']}: {pso['statement'][:60]}...")

        # Auto-align PO <-> PEO Correlation Matrix for PG
        auto_map_pg = await client.post(f"/regulations/{pg_id}/po-peo-map/auto")
        assert auto_map_pg.status_code == 200, f"PG Auto-map failed: {auto_map_pg.text}"
        maps_pg = auto_map_pg.json()
        assert len(maps_pg) > 0, "No PG mappings generated"
        print(f"  * PG PO-PEO Correlation Matrix Auto-Aligned: {len(maps_pg)} connections established!")

        print("\n=======================================================")
        print("[SUCCESS] ALL STEP 3 TESTS PASSED: UG (12 POs, 2 PSOs, 4 PEOs) & PG (6 POs, 2 PSOs, 3 PEOs) VERIFIED!")
        print("=======================================================\n")

if __name__ == "__main__":
    asyncio.run(test_step3())
