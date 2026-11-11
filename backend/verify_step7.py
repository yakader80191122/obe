import asyncio
import httpx

BASE_URL = "http://localhost:8000"

async def main():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=45.0) as client:
        print("=== STEP 7 VERIFICATION: ATTAINMENT MEASUREMENT ENGINE ===")

        # 1. Login
        login_res = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        assert login_res.status_code == 200, f"Login failed: {login_res.text}"
        print(" [OK] 1. Authenticated as IQAC coordinator")

        # 2. Get regulations
        regs = (await client.get("/org/regulations")).json()
        reg_ug = next(r for r in regs if r.get("level") == "UG" or r["id"] == 1)
        reg_pg = next(r for r in regs if r.get("level") == "PG" or r["id"] == 2)
        print(f" [OK] 2. Identified Regulations: UG={reg_ug['code']} (ID {reg_ug['id']}), PG={reg_pg['code']} (ID {reg_pg['id']})")

        # 3. Verify or Initialize Attainment Config
        cfg_ug = (await client.get(f"/regulations/{reg_ug['id']}/attainment-config")).json()
        print(f" [OK] 3. UG Attainment Thresholds (NBA Standard):")
        print(f"      - Benchmark Score Target: {cfg_ug['target_pct']}% marks")
        print(f"      - Levels: L1={cfg_ug['l1_min']}%, L2={cfg_ug['l2_min']}%, L3={cfg_ug['l3_min']}% students meeting target")
        print(f"      - Weights: Internal (CIE)={cfg_ug['internal_weight']*100:.0f}%, External (SEE)={cfg_ug['external_weight']*100:.0f}%")
        print(f"      - Direct vs Indirect: {cfg_ug['direct_weight']*100:.0f}% Direct / {cfg_ug['indirect_weight']*100:.0f}% Indirect")

        # 4. Verify Direct Course Outcome (CO) Attainment for CS201
        ug_courses = (await client.get(f"/regulations/{reg_ug['id']}/courses")).json()
        cs201 = next(c for c in ug_courses if c["code"] == "CS201")
        
        co_att_res = await client.get(f"/courses/{cs201['id']}/attainment")
        assert co_att_res.status_code == 200, f"CO Attainment failed: {co_att_res.text}"
        co_attainments = co_att_res.json()
        assert len(co_attainments) > 0, "CS201 should have computed CO attainments!"

        print(f"\n [OK] 4. Direct CO Attainments for Course CS201 (Data Structures and Algorithms):")
        for co in co_attainments:
            int_pct = f"{co['internal_pct']:.1f}%" if co['internal_pct'] is not None else "N/A"
            ext_pct = f"{co['external_pct']:.1f}%" if co['external_pct'] is not None else "N/A"
            print(f"      - {co['code']}: Overall Level = {co['level']:.2f} / 3.0 "
                  f"(Internal Level={co['internal_level']} [{int_pct}], "
                  f"External Level={co['external_level']} [{ext_pct}])")
            assert co['level'] is not None and co['level'] > 0, f"{co['code']} attainment should be computed"

        # 5. Verify Direct PO & PSO Attainment Rollup for UG Regulation
        po_att_res = await client.get(f"/regulations/{reg_ug['id']}/attainment/po")
        assert po_att_res.status_code == 200, f"PO Attainment failed: {po_att_res.text}"
        po_data = po_att_res.json()

        print(f"\n [OK] 5. UG Direct Program Outcome (PO) Rollup:")
        mapped_pos = [p for p in po_data["pos"] if p["level"] is not None]
        for p in mapped_pos:
            print(f"      - {p['code']}: Attained Level = {p['level']:.2f} / 3.0")
        assert len(mapped_pos) > 0, "At least some POs must have attained levels from CS201 matrix rollup!"

        print(f"      UG Direct PSO Rollup:")
        mapped_psos = [p for p in po_data["psos"] if p["level"] is not None]
        for p in mapped_psos:
            print(f"      - {p['code']}: Attained Level = {p['level']:.2f} / 3.0")
        assert len(mapped_psos) > 0, "At least some PSOs must have attained levels from CS201 matrix rollup!"

        # 6. Verify PEO Attainment Rollup
        peo_att_res = await client.get(f"/regulations/{reg_ug['id']}/peo-attainment")
        assert peo_att_res.status_code == 200, f"PEO Attainment failed: {peo_att_res.text}"
        peo_data = peo_att_res.json()
        print(f"\n [OK] 6. UG Program Educational Objectives (PEOs) Attainment Rollup:")
        for peo in peo_data["peos"]:
            direct_lvl = f"{peo['direct_level']:.2f}" if peo['direct_level'] is not None else "Pending"
            comb_lvl = f"{peo['combined_level']:.2f}" if peo['combined_level'] is not None else "Pending"
            print(f"      - {peo['code']}: Direct = {direct_lvl}, Combined = {comb_lvl}")

        # 7. Create Auditable Annual Attainment Snapshot
        snap_res = await client.post(f"/regulations/{reg_ug['id']}/snapshots", json={"academic_year": "2026-2027"})
        assert snap_res.status_code in (200, 201), f"Create snapshot failed: {snap_res.text}"
        snapshots = snap_res.json()
        print(f"\n [OK] 7. Created Annual Attainment Snapshots for Academic Year 2026-2027:")
        for s in snapshots:
            print(f"      - Entity: {s['entity_type']}, Attained Level: {s['attained_level']}, Target: {s['target_level']}")

        # 8. Verify Snapshot Retrieval
        saved_snaps = (await client.get(f"/regulations/{reg_ug['id']}/snapshots")).json()
        assert len(saved_snaps) >= len(snapshots)
        print(f" [OK] 8. Successfully verified saved annual snapshots in database ({len(saved_snaps)} records)")

        print("\n=== STEP 7: ALL CHECKS PASSED SUCCESSFULLY! ===")

if __name__ == "__main__":
    asyncio.run(main())
