import asyncio
import httpx

BASE_URL = "http://localhost:8000"

async def test_step4():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=30.0) as client:
        print("\n=======================================================")
        print("[TEST] OBE STEP 4 VERIFICATION: COURSES & COURSE OUTCOMES (COs)")
        print("=======================================================\n")

        # 1. Login
        login_res = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        assert login_res.status_code == 200, f"Login failed: {login_res.text}"
        print("[OK] 1. Authenticated as iqac@obe.com (tenant_id=1)")

        # 2. Get regulations
        regs_res = await client.get("/org/regulations")
        assert regs_res.status_code == 200, f"List regulations failed: {regs_res.text}"
        regs = regs_res.json()
        assert len(regs) >= 2, f"Expected at least 2 regulations, found {len(regs)}"

        reg_ug = next((r for r in regs if r.get("level") == "UG" or r["id"] == 1), regs[0])
        reg_pg = next((r for r in regs if r.get("level") == "PG" or r["id"] == 2), regs[1])

        # -----------------------------------------------------------
        # TEST UG COURSES (B.Tech CSE - Regulation ID: reg_ug['id'])
        # -----------------------------------------------------------
        ug_id = reg_ug["id"]
        print(f"\n--- Testing UG Courses: {reg_ug.get('code')} ({reg_ug.get('level')}) (ID: {ug_id}) ---")

        # Check existing or create courses
        ug_courses_res = await client.get(f"/regulations/{ug_id}/courses")
        assert ug_courses_res.status_code == 200, f"Get UG courses failed: {ug_courses_res.text}"
        ug_courses = ug_courses_res.json()

        ug_samples = [
            {"code": "CS201", "title": "Data Structures and Algorithms", "credits": 4, "part": "part_iii", "semester": 3},
            {"code": "CS301", "title": "Cloud Computing and Distributed Systems", "credits": 4, "part": "part_iii", "semester": 5},
        ]

        existing_ug_codes = {c["code"].upper(): c for c in ug_courses}
        active_ug_courses = []

        for sample in ug_samples:
            if sample["code"].upper() in existing_ug_codes:
                course = existing_ug_codes[sample["code"].upper()]
                print(f"  * Found existing UG Course: {course['code']} - {course['title']} (Sem {course['semester']})")
            else:
                create_res = await client.post(f"/regulations/{ug_id}/courses", json=sample)
                assert create_res.status_code in [200, 201], f"Create course failed: {create_res.text}"
                course = create_res.json()
                print(f"  * Created UG Course: {course['code']} - {course['title']} (Sem {course['semester']})")
            active_ug_courses.append(course)

        # Seed and Verify COs for each UG Course
        for course in active_ug_courses:
            c_id = course["id"]
            # Load template COs
            tpl_res = await client.post(f"/courses/{c_id}/cos/template", json={"domain": course["title"]})
            assert tpl_res.status_code in [200, 201], f"Load CO template failed: {tpl_res.text}"
            cos = tpl_res.json()
            assert len(cos) >= 5, f"Expected at least 5 COs for {course['code']}, found {len(cos)}"
            print(f"    -> {course['code']} has {len(cos)} Course Outcomes (CO1-CO5):")
            for co in cos:
                print(f"       [{co['code']}] (Bloom: {co['bloom'].upper()}): {co['statement'][:60]}...")

        # -----------------------------------------------------------
        # TEST PG COURSES (M.Tech AI - Regulation ID: reg_pg['id'])
        # -----------------------------------------------------------
        pg_id = reg_pg["id"]
        print(f"\n--- Testing PG Courses: {reg_pg.get('code')} ({reg_pg.get('level')}) (ID: {pg_id}) ---")

        # Check existing or create courses
        pg_courses_res = await client.get(f"/regulations/{pg_id}/courses")
        assert pg_courses_res.status_code == 200, f"Get PG courses failed: {pg_courses_res.text}"
        pg_courses = pg_courses_res.json()

        pg_samples = [
            {"code": "DS501", "title": "Advanced Deep Learning and Neural Architectures", "credits": 4, "part": "part_iii", "semester": 1},
            {"code": "DS502", "title": "Scalable Big Data Engineering and Streaming", "credits": 4, "part": "part_iii", "semester": 2},
        ]

        existing_pg_codes = {c["code"].upper(): c for c in pg_courses}
        active_pg_courses = []

        for sample in pg_samples:
            if sample["code"].upper() in existing_pg_codes:
                course = existing_pg_codes[sample["code"].upper()]
                print(f"  * Found existing PG Course: {course['code']} - {course['title']} (Sem {course['semester']})")
            else:
                create_res = await client.post(f"/regulations/{pg_id}/courses", json=sample)
                assert create_res.status_code in [200, 201], f"Create course failed: {create_res.text}"
                course = create_res.json()
                print(f"  * Created PG Course: {course['code']} - {course['title']} (Sem {course['semester']})")
            active_pg_courses.append(course)

        # Seed and Verify COs for each PG Course
        for course in active_pg_courses:
            c_id = course["id"]
            # Load template COs
            tpl_res = await client.post(f"/courses/{c_id}/cos/template", json={"domain": course["title"]})
            assert tpl_res.status_code in [200, 201], f"Load CO template failed: {tpl_res.text}"
            cos = tpl_res.json()
            assert len(cos) >= 5, f"Expected at least 5 COs for {course['code']}, found {len(cos)}"
            print(f"    -> {course['code']} has {len(cos)} Course Outcomes (CO1-CO5):")
            for co in cos:
                print(f"       [{co['code']}] (Bloom: {co['bloom'].upper()}): {co['statement'][:60]}...")

        print("\n=======================================================")
        print("[SUCCESS] ALL STEP 4 TESTS PASSED: UG & PG COURSES AND BLOOM-TAGGED COs VERIFIED!")
        print("=======================================================\n")

if __name__ == "__main__":
    asyncio.run(test_step4())
