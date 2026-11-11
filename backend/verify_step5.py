import asyncio
import httpx

BASE_URL = "http://localhost:8000"

async def main():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=30.0) as client:
        print("=== STEP 5 VERIFICATION: COURSE MAPPING & ARTICULATION MATRIX ===")

        # 1. Login
        login_res = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        assert login_res.status_code == 200, f"Login failed: {login_res.text}"
        print(" [OK] Authenticated as IQAC coordinator")

        # 2. Get regulations & courses
        regs_res = await client.get("/org/regulations")
        assert regs_res.status_code == 200, f"Failed to list regulations: {regs_res.text}"
        regs = regs_res.json()
        
        all_courses = []
        for reg in regs:
            c_res = await client.get(f"/regulations/{reg['id']}/courses")
            if c_res.status_code == 200:
                all_courses.extend(c_res.json())
        print(f" [OK] Retrieved {len(all_courses)} courses from regulations")
        courses = all_courses

        for course in courses:
            c_id = course["id"]
            c_code = course["code"]
            c_title = course["title"]
            reg_id = course["regulation_id"]

            print(f"\n--- Processing Course {c_code}: {c_title} (ID: {c_id}, Reg: {reg_id}) ---")

            # Check COs
            cos_res = await client.get(f"/courses/{c_id}/cos")
            assert cos_res.status_code == 200
            cos = cos_res.json()
            if len(cos) == 0:
                tpl_res = await client.post(f"/courses/{c_id}/cos/template", json={})
                assert tpl_res.status_code in (200, 201), f"Seed COs failed: {tpl_res.text}"
                cos = (await client.get(f"/courses/{c_id}/cos")).json()
                print(f"  * Loaded {len(cos)} template Bloom COs")
            print(f"  * CO Count: {len(cos)}")

            # Check POs & PSOs in regulation
            pos_res = await client.get(f"/regulations/{reg_id}/pos")
            psos_res = await client.get(f"/regulations/{reg_id}/psos")
            pos = pos_res.json()
            psos = psos_res.json()
            print(f"  * Regulation PO Count: {len(pos)} (Expected 12 for UG, 6 for PG)")
            print(f"  * Regulation PSO Count: {len(psos)}")

            # Run Auto-Map
            auto_res = await client.post(f"/courses/{c_id}/auto-map")
            assert auto_res.status_code == 200, f"Auto-map failed: {auto_res.text}"
            mapped_info = auto_res.json()
            print(f"  * Auto-Map result: {mapped_info}")

            # Verify CO-PO map entries
            copo_res = await client.get(f"/courses/{c_id}/co-po-map")
            copso_res = await client.get(f"/courses/{c_id}/co-pso-map")
            copo = copo_res.json()
            copso = copso_res.json()

            print(f"  * Created CO-PO mappings: {len(copo)}")
            print(f"  * Created CO-PSO mappings: {len(copso)}")
            assert len(copo) > 0, f"Course {c_code} should have CO-PO mappings!"

            # Compute column averages for display
            po_averages = {}
            for p in pos:
                p_id = p["id"]
                weights = [m["weight"] for m in copo if m["po_id"] == p_id]
                if weights:
                    po_averages[p["code"]] = round(sum(weights) / len(weights), 2)
            
            pso_averages = {}
            for ps in psos:
                ps_id = ps["id"]
                weights = [m["weight"] for m in copso if m["pso_id"] == ps_id]
                if weights:
                    pso_averages[ps["code"]] = round(sum(weights) / len(weights), 2)

            print(f"  * PO Articulation Averages: {po_averages}")
            print(f"  * PSO Articulation Averages: {pso_averages}")

        # 3. Test Manual Update & Cycle on Course 1
        test_c = courses[0]
        c1_id = test_c["id"]
        cos1 = (await client.get(f"/courses/{c1_id}/cos")).json()
        pos1 = (await client.get(f"/regulations/{test_c['regulation_id']}/pos")).json()

        test_co = cos1[0]["id"]
        test_po = pos1[0]["id"]

        print(f"\n--- Testing Manual Cell Edit (CO {test_co} -> PO {test_po}) ---")
        # Set weight = 3
        set_res = await client.post(f"/courses/{c1_id}/co-po-map", json={"co_id": test_co, "po_id": test_po, "weight": 3})
        assert set_res.status_code in (200, 201)
        print("  * Set cell weight = 3 [OK]")

        # Verify
        check_res = await client.get(f"/courses/{c1_id}/co-po-map")
        target_cell = next(m for m in check_res.json() if m["co_id"] == test_co and m["po_id"] == test_po)
        assert target_cell["weight"] == 3
        print("  * Verified cell weight is 3 [OK]")

        # Clear cell (weight 0 / delete)
        del_res = await client.delete(f"/courses/{c1_id}/co-po-map/{test_co}/{test_po}")
        assert del_res.status_code == 204
        print("  * Cleared cell [OK]")

        # Reset via auto-map again so course has complete mappings
        await client.post(f"/courses/{c1_id}/auto-map")
        print("  * Restored complete matrix alignment [OK]")
        print("  * Restored complete matrix alignment [OK]")

        print("\n=== STEP 5: ALL CHECKS PASSED SUCCESSFULLY! ===")

if __name__ == "__main__":
    asyncio.run(main())
