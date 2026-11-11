import asyncio
import httpx

BASE = "http://localhost:8000"

async def test_step1():
    async with httpx.AsyncClient(base_url=BASE) as client:
        # 1. Login as IQAC
        print("[1] Logging in as IQAC Admin (iqac@obe.com)...")
        res = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        assert res.status_code == 200, f"Login failed: {res.text}"
        cookies = res.cookies
        print("    -> Login successful!")

        # 2. Check me() endpoint for college vision & mission
        print("[2] Checking /auth/me for college vision and mission...")
        res = await client.get("/auth/me", cookies=cookies)
        assert res.status_code == 200
        me = res.json()
        print(f"    -> College Name: {me['college_name']}")
        print(f"    -> College Vision: {me['college_vision']}")
        print(f"    -> College Mission: {me['college_mission']}")
        assert me["college_vision"] is not None
        assert me["college_mission"] is not None

        # 3. Create Department with Vision and Mission
        print("[3] Creating Academic Department (CSE)...")
        dept_payload = {
            "name": "Computer Science and Engineering",
            "code": "CSE",
            "vision": "To be a center of excellence in computer science education and innovation.",
            "mission": "Provide world-class computing education and cultivate ethical technological leaders."
        }
        res = await client.post("/org/departments", json=dept_payload, cookies=cookies)
        assert res.status_code == 201, f"Dept creation failed: {res.text}"
        dept = res.json()
        dept_id = dept["id"]
        print(f"    -> Created Dept: ID={dept_id}, Code={dept['code']}, Name={dept['name']}")
        print(f"    -> Dept Mission: {dept['mission']}")

        # 4. Create Undergraduate (UG) Program
        print("[4] Creating Undergraduate (UG) Program: B.Tech CSE...")
        ug_payload = {
            "department_id": dept_id,
            "name": "B.Tech Computer Science and Engineering",
            "level": "UG",
            "degree": "B.Tech",
            "vision": "Empower UG students with strong software and systems fundamentals.",
            "mission": "Deliver outcome-based undergraduate curriculum mapped to Washington Accord POs."
        }
        res = await client.post("/org/programs", json=ug_payload, cookies=cookies)
        assert res.status_code == 201, f"UG Program creation failed: {res.text}"
        ug_prog = res.json()
        print(f"    -> Created UG Program: ID={ug_prog['id']}, Level={ug_prog['level']}, Degree={ug_prog['degree']}")
        assert ug_prog["level"] == "UG"

        # 5. Create Postgraduate (PG) Program
        print("[5] Creating Postgraduate (PG) Program: M.Tech Data Science...")
        pg_payload = {
            "department_id": dept_id,
            "name": "M.Tech Data Science & AI",
            "level": "PG",
            "degree": "M.Tech",
            "vision": "Foster cutting-edge research in machine learning and data engineering.",
            "mission": "Advance scientific discovery and high-impact industry research."
        }
        res = await client.post("/org/programs", json=pg_payload, cookies=cookies)
        assert res.status_code == 201, f"PG Program creation failed: {res.text}"
        pg_prog = res.json()
        print(f"    -> Created PG Program: ID={pg_prog['id']}, Level={pg_prog['level']}, Degree={pg_prog['degree']}")
        assert pg_prog["level"] == "PG"

        # 6. Test Level Filtering
        print("[6] Testing Program Level Filtering (UG vs PG)...")
        res_ug = await client.get("/org/programs?level=UG", cookies=cookies)
        ug_list = res_ug.json()
        print(f"    -> UG count: {len(ug_list)} (Names: {[p['name'] for p in ug_list]})")
        assert all(p["level"] == "UG" for p in ug_list)

        res_pg = await client.get("/org/programs?level=PG", cookies=cookies)
        pg_list = res_pg.json()
        print(f"    -> PG count: {len(pg_list)} (Names: {[p['name'] for p in pg_list]})")
        assert all(p["level"] == "PG" for p in pg_list)

        # 7. Create Regulations for UG and PG
        print("[7] Creating Regulations for UG and PG...")
        res_reg_ug = await client.post("/org/regulations", json={
            "program_id": ug_prog["id"],
            "code": "R2024-UG",
            "year": 2024
        }, cookies=cookies)
        assert res_reg_ug.status_code == 201
        reg_ug = res_reg_ug.json()
        print(f"    -> Created UG Regulation: ID={reg_ug['id']}, Code={reg_ug['code']}")

        res_reg_pg = await client.post("/org/regulations", json={
            "program_id": pg_prog["id"],
            "code": "R2024-PG",
            "year": 2024
        }, cookies=cookies)
        assert res_reg_pg.status_code == 201
        reg_pg = res_reg_pg.json()
        print(f"    -> Created PG Regulation: ID={reg_pg['id']}, Code={reg_pg['code']}")

        print("\n=======================================================")
        print(" [SUCCESS] STEP 1 VERIFIED COMPLETELY AND AUDITED!    ")
        print("=======================================================")

if __name__ == "__main__":
    asyncio.run(test_step1())
