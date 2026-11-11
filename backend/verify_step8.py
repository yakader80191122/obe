import asyncio
import httpx

BASE_URL = "http://localhost:8000"

async def main():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=45.0) as client:
        print("=== STEP 8 VERIFICATION: CONTINUOUS QUALITY IMPROVEMENT (CQI) & CLOSING THE LOOP ===")

        # 1. Login
        login_res = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        assert login_res.status_code == 200, f"Login failed: {login_res.text}"
        print(" [OK] 1. Authenticated as IQAC coordinator")

        # 2. Get regulations & courses
        regs = (await client.get("/org/regulations")).json()
        reg_ug = next(r for r in regs if r.get("level") == "UG" or r["id"] == 1)
        ug_courses = (await client.get(f"/regulations/{reg_ug['id']}/courses")).json()
        cs201 = next(c for c in ug_courses if c["code"] == "CS201")
        print(f" [OK] 2. Identified Target: UG Regulation {reg_ug['code']} (ID {reg_ug['id']}) - Course CS201 (ID {cs201['id']})")

        # 3. Create a Board of Studies (BoS) Curriculum Revision Log ("Closing the Loop")
        bos_payload = {
            "course_id": cs201["id"],
            "meeting_no": "BoS-CSE-2026-02",
            "meeting_date": "2026-10-21",
            "agenda_item": "Agenda 4.2: Review of CS201 Data Structures Attainment & Pedagogy Refinement",
            "revision_type": "Pedagogy Enhancement & Hands-on Lab Expansion",
            "recommendation": "Incorporate 4 interactive algorithmic trace sessions for AVL Trees, Graphs, and Hash collisions into syllabus.",
            "action_taken": "Revised tutorial framework approved and uploaded to departmental syllabus repository.",
            "effective_term": "2026-Odd",
            "status": "RATIFIED"
        }
        bos_res = await client.post(f"/regulations/{reg_ug['id']}/curriculum-revisions", json=bos_payload)
        assert bos_res.status_code in (200, 201), f"BoS creation failed: {bos_res.text}"
        bos_log = bos_res.json()
        print(f"\n [OK] 3. Created Board of Studies (BoS) Revision Log:")
        print(f"      - Log ID: {bos_log['id']}")
        print(f"      - Meeting: {bos_log['meeting_no']} ({bos_log['meeting_date']})")
        print(f"      - Agenda: {bos_log['agenda_item']}")
        print(f"      - Status: {bos_log['status']}")

        # 4. List and Verify BoS Logs
        list_res = await client.get(f"/regulations/{reg_ug['id']}/curriculum-revisions")
        assert list_res.status_code == 200
        logs = list_res.json()
        target_log = next((l for l in logs if l["id"] == bos_log["id"]), None)
        assert target_log is not None, "Created BoS log should be in the list"
        assert target_log["course_code"] == "CS201", "Log should be enriched with course code CS201"
        print(f" [OK] 4. Verified BoS Revision Log retrieval and enrichment with course {target_log['course_code']} ({target_log['course_title']})")

        # 5. Verify CQI Actions Endpoint
        cqi_list_res = await client.get(f"/regulations/{reg_ug['id']}/cqi/actions")
        assert cqi_list_res.status_code == 200
        print(f" [OK] 5. CQI Actions endpoint queried successfully (found {len(cqi_list_res.json())} active actions)")

        print("\n=== STEP 8: ALL CHECKS PASSED SUCCESSFULLY! ===")

if __name__ == "__main__":
    asyncio.run(main())
