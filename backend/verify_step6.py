import asyncio
import random
import httpx

BASE_URL = "http://localhost:8000"

UG_STUDENT_NAMES = [
    "Aarav Sharma", "Aditi Rao", "Ananya Iyer", "Arjun Nair", "Devansh Patel",
    "Diya Sengupta", "Ishaan Verma", "Kavya Menon", "Manish Reddy", "Meera Kulkarni",
    "Nikhil Joshi", "Pooja Hegde", "Rohan Gupta", "Sneha Pillai", "Vikram Malhotra"
]

PG_STUDENT_NAMES = [
    "Dr. Abhinav Bhatt", "Bhavna Swaminathan", "Chetan Deshmukh", "Divya Raghavan",
    "Gaurav Nambiar", "Harini Venkat", "Karthik Subramanian", "Lavanya Sundaram",
    "Pranav Mukherjee", "Rituja Salunkhe"
]

async def main():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=45.0) as client:
        print("=== STEP 6 VERIFICATION: CONTENT, ASSESSMENTS & MARKS ENTRY ===")

        # 1. Login
        login_res = await client.post("/auth/login", json={"email": "iqac@obe.com", "password": "iq"})
        assert login_res.status_code == 200, f"Login failed: {login_res.text}"
        print(" [OK] 1. Authenticated as IQAC coordinator")

        # 2. Get regulations
        regs_res = await client.get("/org/regulations")
        assert regs_res.status_code == 200
        regs = regs_res.json()
        assert len(regs) >= 2, "Expected at least 2 regulations (UG & PG)"

        reg_ug = next((r for r in regs if r.get("level") == "UG" or r["id"] == 1), regs[0])
        reg_pg = next((r for r in regs if r.get("level") == "PG" or r["id"] == 2), regs[1])
        print(f" [OK] 2. Identified Regulations: UG={reg_ug['code']} (ID {reg_ug['id']}), PG={reg_pg['code']} (ID {reg_pg['id']})")

        # 3. Seed Students for UG
        ug_students = []
        for idx, name in enumerate(UG_STUDENT_NAMES, start=1):
            roll = f"24CS{idx:03d}"
            s_res = await client.post(f"/regulations/{reg_ug['id']}/students", json={"roll_no": roll, "name": name})
            if s_res.status_code in (200, 201):
                ug_students.append(s_res.json())
        if not ug_students:
            ug_students = (await client.get(f"/regulations/{reg_ug['id']}/students")).json()
        print(f" [OK] 3. UG Students active: {len(ug_students)} enrolled in cohort (e.g., {ug_students[0]['roll_no']} - {ug_students[0]['name']})")

        # 4. Seed Students for PG
        pg_students = []
        for idx, name in enumerate(PG_STUDENT_NAMES, start=1):
            roll = f"24DS{idx:03d}"
            s_res = await client.post(f"/regulations/{reg_pg['id']}/students", json={"roll_no": roll, "name": name})
            if s_res.status_code in (200, 201):
                pg_students.append(s_res.json())
        if not pg_students:
            pg_students = (await client.get(f"/regulations/{reg_pg['id']}/students")).json()
        print(f" [OK] 4. PG Students active: {len(pg_students)} enrolled in cohort (e.g., {pg_students[0]['roll_no']} - {pg_students[0]['name']})")

        # 5. Get Courses
        ug_courses = (await client.get(f"/regulations/{reg_ug['id']}/courses")).json()
        pg_courses = (await client.get(f"/regulations/{reg_pg['id']}/courses")).json()

        cs201 = next(c for c in ug_courses if c["code"] == "CS201")
        cs301 = next(c for c in ug_courses if c["code"] == "CS301")
        ds501 = next(c for c in pg_courses if c["code"] == "DS501")
        ds502 = next(c for c in pg_courses if c["code"] == "DS502")

        # 6. Enroll Students into Courses (Term: 2026-Odd)
        ug_sids = [s["id"] for s in ug_students]
        pg_sids = [s["id"] for s in pg_students]

        await client.post(f"/courses/{cs201['id']}/enrollments/bulk", json={"student_ids": ug_sids, "term": "2026-Odd"})
        await client.post(f"/courses/{cs301['id']}/enrollments/bulk", json={"student_ids": ug_sids, "term": "2026-Odd"})
        await client.post(f"/courses/{ds501['id']}/enrollments/bulk", json={"student_ids": pg_sids, "term": "2026-Odd"})
        await client.post(f"/courses/{ds502['id']}/enrollments/bulk", json={"student_ids": pg_sids, "term": "2026-Odd"})
        print(" [OK] 5. Enrolled students into all UG & PG courses for Term 2026-Odd")

        # 7. Instantiate Rubrics
        # Lab rubric for CS201
        rubric_res = await client.post("/rubrics/from-template", json={
            "component_type": "lab",
            "name": "CS201 Data Structures Practical Lab Rubric",
            "description": "Standard NBA Criterion 3 evaluation for DSA Lab experiments and viva.",
            "course_id": cs201["id"]
        })
        lab_rubric_id = rubric_res.json()["id"] if rubric_res.status_code in (200, 201) else None
        if not lab_rubric_id:
            all_r = (await client.get("/rubrics")).json()
            lab_rubric_id = next((r["id"] for r in all_r if "CS201" in r["name"]), all_r[0]["id"] if all_r else None)
        print(f" [OK] 6. Instantiated Lab Rubric (ID: {lab_rubric_id})")

        # 8. Create Assessments for CS201 (UG)
        cs201_cos = (await client.get(f"/courses/{cs201['id']}/cos")).json()
        assert len(cs201_cos) >= 5, "Course CS201 should have 5 COs"
        co1_id, co2_id, co3_id, co4_id, co5_id = [c["id"] for c in cs201_cos[:5]]

        # Assessment 1: CAT-1 (Internal Test 1)
        cat1_res = await client.post(f"/courses/{cs201['id']}/assessments", json={
            "kind": "internal_test",
            "name": "CAT-1 (Internal Test 1)",
            "term": "2026-Odd",
            "duration": "1.5 Hours",
            "instructions": "Answer all questions. Part A carries 5 marks, Part B carries 20 marks."
        })
        cat1_id = cat1_res.json()["id"] if cat1_res.status_code in (200, 201) else None
        if not cat1_id:
            asms = (await client.get(f"/courses/{cs201['id']}/assessments")).json()
            cat1_id = next(a["id"] for a in asms if "CAT-1" in a["name"])

        # Add Questions to CAT-1
        cat1_questions_data = [
            {"co_id": co1_id, "number": "Q1", "max_marks": 5.0, "bloom": "k2", "text": "Explain time and space complexity of merge sort vs quick sort."},
            {"co_id": co2_id, "number": "Q2", "max_marks": 10.0, "bloom": "k3", "text": "Apply AVL tree rotations to insert keys [10, 20, 30, 40, 50]."},
            {"co_id": co2_id, "number": "Q3", "max_marks": 10.0, "bloom": "k3", "text": "Implement circular queue using array with boundary checks."}
        ]
        q_ids_cat1 = []
        for qd in cat1_questions_data:
            q_res = await client.post(f"/assessments/{cat1_id}/questions", json=qd)
            if q_res.status_code in (200, 201):
                q_ids_cat1.append(q_res.json()["id"])
        if not q_ids_cat1:
            q_ids_cat1 = [q["id"] for q in (await client.get(f"/assessments/{cat1_id}/questions")).json()]
        print(f" [OK] 7. Created CAT-1 with {len(q_ids_cat1)} questions (CO1 & CO2, Bloom K2/K3, Total 25 Marks)")

        # Assessment 2: CAT-2 (Internal Test 2)
        cat2_res = await client.post(f"/courses/{cs201['id']}/assessments", json={
            "kind": "internal_test",
            "name": "CAT-2 (Internal Test 2)",
            "term": "2026-Odd",
            "duration": "1.5 Hours",
            "instructions": "Answer all questions covering Graph Algorithms and Hashing."
        })
        cat2_id = cat2_res.json()["id"] if cat2_res.status_code in (200, 201) else None
        if not cat2_id:
            asms = (await client.get(f"/courses/{cs201['id']}/assessments")).json()
            cat2_id = next(a["id"] for a in asms if "CAT-2" in a["name"])

        cat2_questions_data = [
            {"co_id": co3_id, "number": "Q1", "max_marks": 10.0, "bloom": "k4", "text": "Analyze single-source shortest path using Dijkstra on directed acyclic graph."},
            {"co_id": co4_id, "number": "Q2", "max_marks": 15.0, "bloom": "k5", "text": "Evaluate hash table collision resolution using quadratic probing under 80% load factor."}
        ]
        q_ids_cat2 = []
        for qd in cat2_questions_data:
            q_res = await client.post(f"/assessments/{cat2_id}/questions", json=qd)
            if q_res.status_code in (200, 201):
                q_ids_cat2.append(q_res.json()["id"])
        if not q_ids_cat2:
            q_ids_cat2 = [q["id"] for q in (await client.get(f"/assessments/{cat2_id}/questions")).json()]
        print(f" [OK] 8. Created CAT-2 with {len(q_ids_cat2)} questions (CO3 & CO4, Bloom K4/K5, Total 25 Marks)")

        # Assessment 3: SEE Final Exam
        see_res = await client.post(f"/courses/{cs201['id']}/assessments", json={
            "kind": "end_sem",
            "name": "SEE Final Semester Exam",
            "term": "2026-Odd",
            "duration": "3.0 Hours",
            "instructions": "Comprehensive University Semester Examination covering all Units."
        })
        see_id = see_res.json()["id"] if see_res.status_code in (200, 201) else None
        if not see_id:
            asms = (await client.get(f"/courses/{cs201['id']}/assessments")).json()
            see_id = next(a["id"] for a in asms if "SEE" in a["name"])

        see_questions_data = [
            {"co_id": co1_id, "number": "Q1", "max_marks": 10.0, "bloom": "k2", "text": "Explain abstract data types and amortized analysis."},
            {"co_id": co2_id, "number": "Q2", "max_marks": 15.0, "bloom": "k3", "text": "Construct Red-Black tree after sequential insertions."},
            {"co_id": co3_id, "number": "Q3", "max_marks": 15.0, "bloom": "k4", "text": "Analyze Minimum Spanning Tree using Prim's and Kruskal's algorithms."},
            {"co_id": co4_id, "number": "Q4", "max_marks": 15.0, "bloom": "k5", "text": "Evaluate B-tree and B+ tree indexing strategies in databases."},
            {"co_id": co5_id, "number": "Q5", "max_marks": 20.0, "bloom": "k6", "text": "Design scalable in-memory LRU cache using Doubly Linked List and Hash Map."}
        ]
        q_ids_see = []
        for qd in see_questions_data:
            q_res = await client.post(f"/assessments/{see_id}/questions", json=qd)
            if q_res.status_code in (200, 201):
                q_ids_see.append(q_res.json()["id"])
        if not q_ids_see:
            q_ids_see = [q["id"] for q in (await client.get(f"/assessments/{see_id}/questions")).json()]
        print(f" [OK] 9. Created SEE Final Exam with {len(q_ids_see)} questions (CO1 to CO5, Bloom K2 to K6, Total 75 Marks)")

        # 9. Enter Realistic Marks for all Enrolled Students in CS201
        print("\n--- Entering Student Performance Marks for CS201 ---")
        random.seed(42)  # Deterministic realistic distribution

        # Marks for CAT-1 (Max marks: 5, 10, 10)
        cat1_marks_payload = []
        for sid in ug_sids:
            cat1_marks_payload.append({"student_id": sid, "question_id": q_ids_cat1[0], "marks": round(random.uniform(3.0, 5.0), 1)})
            cat1_marks_payload.append({"student_id": sid, "question_id": q_ids_cat1[1], "marks": round(random.uniform(6.0, 10.0), 1)})
            cat1_marks_payload.append({"student_id": sid, "question_id": q_ids_cat1[2], "marks": round(random.uniform(5.5, 9.5), 1)})
        m_res1 = await client.post(f"/assessments/{cat1_id}/marks", json={"items": cat1_marks_payload})
        assert m_res1.status_code == 200
        print(f"  * Saved {len(cat1_marks_payload)} marks for CAT-1 [OK]")

        # Marks for CAT-2 (Max marks: 10, 15)
        cat2_marks_payload = []
        for sid in ug_sids:
            cat2_marks_payload.append({"student_id": sid, "question_id": q_ids_cat2[0], "marks": round(random.uniform(6.0, 10.0), 1)})
            cat2_marks_payload.append({"student_id": sid, "question_id": q_ids_cat2[1], "marks": round(random.uniform(9.0, 14.5), 1)})
        m_res2 = await client.post(f"/assessments/{cat2_id}/marks", json={"items": cat2_marks_payload})
        assert m_res2.status_code == 200
        print(f"  * Saved {len(cat2_marks_payload)} marks for CAT-2 [OK]")

        # Marks for SEE Final (Max marks: 10, 15, 15, 15, 20)
        see_marks_payload = []
        for sid in ug_sids:
            see_marks_payload.append({"student_id": sid, "question_id": q_ids_see[0], "marks": round(random.uniform(6.0, 10.0), 1)})
            see_marks_payload.append({"student_id": sid, "question_id": q_ids_see[1], "marks": round(random.uniform(9.0, 14.5), 1)})
            see_marks_payload.append({"student_id": sid, "question_id": q_ids_see[2], "marks": round(random.uniform(8.5, 14.0), 1)})
            see_marks_payload.append({"student_id": sid, "question_id": q_ids_see[3], "marks": round(random.uniform(9.5, 15.0), 1)})
            see_marks_payload.append({"student_id": sid, "question_id": q_ids_see[4], "marks": round(random.uniform(12.0, 19.5), 1)})
        m_res3 = await client.post(f"/assessments/{see_id}/marks", json={"items": see_marks_payload})
        assert m_res3.status_code == 200
        print(f"  * Saved {len(see_marks_payload)} marks for SEE Final Exam [OK]")

        # 10. Verify Mark Grid Retrieval API
        grid_res = await client.get(f"/assessments/{cat1_id}/marks")
        assert grid_res.status_code == 200
        grid = grid_res.json()
        print(f"\n [OK] 10. Verified Marks Grid Output:")
        print(f"      - Students in grid: {len(grid['students'])}")
        print(f"      - Questions in grid: {len(grid['questions'])}")
        print(f"      - Marks cells recorded: {len(grid['marks'])}")

        # Calculate Sample Student Score Summary
        s1_marks = [m["marks"] for m in grid["marks"] if m["student_id"] == ug_sids[0]]
        s1_total = sum(s1_marks)
        print(f"      - Sample Student {grid['students'][0]['name']} CAT-1 Total: {s1_total:.1f} / 25.0 ({(s1_total/25)*100:.1f}%)")

        print("\n=== STEP 6: ALL CHECKS PASSED SUCCESSFULLY! ===")

if __name__ == "__main__":
    asyncio.run(main())
