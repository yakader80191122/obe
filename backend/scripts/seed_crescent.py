"""Seed complete 4-Year / 8-Semester multi-year curriculum and multi-batch student data 
for Crescent Institute (crescentadmin@obe.com).

Run from the backend/ directory:
    python -m scripts.seed_crescent
"""
import asyncio
from sqlalchemy import select
from app.db import SessionFactory
from app.enums import AssessmentKind, Bloom, CoursePart, Role, SurveyKind, SurveyStatus, CQITargetKind, CQIStatus
from app.models import (
    CO, COPOMap, COPSOMap, College, Course, CourseAssignment, Department,
    PO, PSO, Program, Regulation, User,
    Assessment, AttainmentConfig, Enrollment, Mark, Question, Student,
    Survey, SurveyAnswer, SurveyQuestion, SurveyResponse, CQIAction
)
from app.security import hash_password

TARGET_EMAIL = "crescentadmin@obe.com"
TARGET_PASSWORD = "admin123"

async def seed_crescent():
    async with SessionFactory() as s:
        # 1. College & Users
        user = (await s.execute(select(User).where(User.email == TARGET_EMAIL))).scalar_one_or_none()
        if user and user.college_id:
            college = (await s.execute(select(College).where(College.id == user.college_id))).scalar_one_or_none()
        else:
            college = (await s.execute(select(College).where(College.code == "CRESCENT"))).scalar_one_or_none()

        if not college:
            college = College(name="BS Abdur Rahman Crescent Institute of Science and Technology", code="CRESCENT")
            s.add(college)
            await s.flush()

        college.name = "BS Abdur Rahman Crescent Institute of Science and Technology"
        college.code = "CRESCENT"
        cid = college.id

        if not user:
            user = User(
                email=TARGET_EMAIL,
                password_hash=hash_password(TARGET_PASSWORD),
                role=Role.IQAC,
                college_id=cid,
                is_active=True
            )
            s.add(user)
        else:
            user.password_hash = hash_password(TARGET_PASSWORD)
            user.college_id = cid
            user.role = Role.IQAC
            user.is_active = True

        hod_user = (await s.execute(select(User).where(User.email == "hod.cse@crescent.edu"))).scalar_one_or_none()
        if not hod_user:
            hod_user = User(email="hod.cse@crescent.edu", password_hash=hash_password(TARGET_PASSWORD), role=Role.HOD, college_id=cid)
            s.add(hod_user)

        faculty_user = (await s.execute(select(User).where(User.email == "faculty.cse@crescent.edu"))).scalar_one_or_none()
        if not faculty_user:
            faculty_user = User(email="faculty.cse@crescent.edu", password_hash=hash_password(TARGET_PASSWORD), role=Role.FACULTY, college_id=cid)
            s.add(faculty_user)

        await s.flush()

        print(f"Seeding 4-Year / 8-Semester Multi-Batch Data for Crescent Institute (Tenant ID: {cid})...")

        # 2. Departments & Programs
        dept_cse = (await s.execute(select(Department).where(Department.tenant_id == cid, Department.code == "CSE"))).scalar_one_or_none()
        if not dept_cse:
            dept_cse = Department(name="Computer Science & Engineering", code="CSE", tenant_id=cid)
            s.add(dept_cse)
            await s.flush()

        prog_cse = (await s.execute(select(Program).where(Program.tenant_id == cid, Program.name == "B.Tech Computer Science & Engineering"))).scalar_one_or_none()
        if not prog_cse:
            prog_cse = Program(department_id=dept_cse.id, name="B.Tech Computer Science & Engineering", tenant_id=cid)
            s.add(prog_cse)
            await s.flush()

        # 3. Regulation R2024
        reg_2024 = (await s.execute(select(Regulation).where(Regulation.tenant_id == cid, Regulation.program_id == prog_cse.id, Regulation.code == "R2024"))).scalar_one_or_none()
        if not reg_2024:
            reg_2024 = Regulation(program_id=prog_cse.id, code="R2024", year=2024, tenant_id=cid)
            s.add(reg_2024)
            await s.flush()

        # 4. Program Outcomes (POs 1-12) & PSOs
        po_data = [
            ("PO1", "Engineering Knowledge: Apply mathematics, science, and engineering fundamentals."),
            ("PO2", "Problem Analysis: Identify and analyze complex engineering problems."),
            ("PO3", "Design/Development of Solutions: Design solutions for complex software problems."),
            ("PO4", "Conduct Investigations of Complex Problems: Use research-based methods."),
            ("PO5", "Modern Tool Usage: Create, select, and apply modern IT tools."),
            ("PO6", "The Engineer and Society: Apply reasoning informed by contextual knowledge."),
            ("PO7", "Environment and Sustainability: Understand professional engineering solutions."),
            ("PO8", "Ethics: Apply ethical principles and commit to professional ethics."),
            ("PO9", "Individual and Team Work: Function effectively as an individual or team member."),
            ("PO10", "Communication: Communicate effectively on complex engineering activities."),
            ("PO11", "Project Management and Finance: Demonstrate management knowledge."),
            ("PO12", "Life-long Learning: Recognize the need for independent life-long learning."),
        ]

        existing_pos = (await s.execute(select(PO).where(PO.regulation_id == reg_2024.id))).scalars().all()
        po_map = {p.code: p for p in existing_pos}
        for code, stmt in po_data:
            if code not in po_map:
                po_obj = PO(regulation_id=reg_2024.id, code=code, statement=stmt, tenant_id=cid)
                s.add(po_obj)
                await s.flush()
                po_map[code] = po_obj

        existing_psos = (await s.execute(select(PSO).where(PSO.regulation_id == reg_2024.id))).scalars().all()
        pso_map = {p.code: p for p in existing_psos}
        pso_data = [
            ("PSO1", "Software Systems: Design and develop efficient algorithmic software solutions."),
            ("PSO2", "Cloud & AI Security: Apply cloud architecture and AI techniques to secure enterprise data.")
        ]
        for code, stmt in pso_data:
            if code not in pso_map:
                pso_obj = PSO(regulation_id=reg_2024.id, code=code, statement=stmt, tenant_id=cid)
                s.add(pso_obj)
                await s.flush()
                pso_map[code] = pso_obj

        # 5. Courses across ALL 8 Semesters (1st Year to 4th Year)
        sem_courses_def = [
            # 1st Year (Sem 1 & 2)
            (1, "CS101", "Programming in C & Problem Solving", 3, [
                ("CO1", "Formulate logic and algorithms using control flow structures", Bloom.K2),
                ("CO2", "Implement functions, arrays, and pointer manipulation in C", Bloom.K3),
            ]),
            (2, "CS102", "Data Structures Fundamentals", 4, [
                ("CO1", "Demonstrate basic linear data structures and recursion", Bloom.K3),
                ("CO2", "Implement sorting and searching algorithms", Bloom.K3),
            ]),
            # 2nd Year (Sem 3 & 4)
            (3, "CSB2101", "Advanced Data Structures & Algorithms", 4, [
                ("CO1", "Analyze asymptotic notation and algorithmic complexity", Bloom.K4),
                ("CO2", "Implement stacks, queues, and linked list operations", Bloom.K3),
                ("CO3", "Construct binary trees, BSTs, and graph traversals", Bloom.K3),
                ("CO4", "Evaluate hashing techniques and minimum spanning trees", Bloom.K5),
            ]),
            (4, "CSB2102", "Object Oriented Programming in Java", 3, [
                ("CO1", "Apply OOP principles including inheritance, polymorphism, and interfaces", Bloom.K3),
                ("CO2", "Implement multithreading, exception handling, and Java I/O streams", Bloom.K4),
            ]),
            # 3rd Year (Sem 5 & 6)
            (5, "CS301", "Operating Systems & Systems Programming", 4, [
                ("CO1", "Analyze CPU scheduling, process synchronization, and deadlock prevention", Bloom.K4),
                ("CO2", "Evaluate virtual memory management and file system implementation", Bloom.K5),
            ]),
            (6, "CS302", "Database Management Systems & SQL", 4, [
                ("CO1", "Design ER diagrams and 3NF/BCNF relational database schemas", Bloom.K4),
                ("CO2", "Construct complex SQL queries, views, and ACID transaction locks", Bloom.K4),
            ]),
            # 4th Year (Sem 7 & 8)
            (7, "CS401", "Cloud Computing & Distributed Systems", 3, [
                ("CO1", "Deploy microservice architectures on AWS/Azure cloud infrastructure", Bloom.K4),
                ("CO2", "Evaluate containerization using Docker and Kubernetes cluster management", Bloom.K5),
            ]),
            (8, "CS402", "Artificial Intelligence & Machine Learning", 4, [
                ("CO1", "Implement supervised regression, classification, and neural networks", Bloom.K4),
                ("CO2", "Evaluate deep learning models and natural language processing pipelines", Bloom.K5),
            ]),
        ]

        course_objects = {}
        co_objects = {}

        for sem, code, title, credits_val, cos_def in sem_courses_def:
            crs = (await s.execute(select(Course).where(Course.regulation_id == reg_2024.id, Course.code == code))).scalar_one_or_none()
            if not crs:
                crs = Course(
                    regulation_id=reg_2024.id,
                    code=code,
                    title=title,
                    credits=credits_val,
                    part=CoursePart.PART_III,
                    semester=sem,
                    tenant_id=cid
                )
                s.add(crs)
                await s.flush()
            course_objects[code] = crs

            # Assign faculty to course
            assign = (await s.execute(select(CourseAssignment).where(CourseAssignment.user_id == faculty_user.id, CourseAssignment.course_id == crs.id))).scalar_one_or_none()
            if not assign:
                s.add(CourseAssignment(user_id=faculty_user.id, course_id=crs.id, tenant_id=cid))

            # COs
            for co_code, stmt, bloom_lvl in cos_def:
                co_obj = (await s.execute(select(CO).where(CO.course_id == crs.id, CO.code == co_code))).scalar_one_or_none()
                if not co_obj:
                    co_obj = CO(course_id=crs.id, code=co_code, statement=stmt, bloom=bloom_lvl, tenant_id=cid)
                    s.add(co_obj)
                    await s.flush()
                co_objects[f"{code}_{co_code}"] = co_obj

                copo = (await s.execute(select(COPOMap).where(COPOMap.co_id == co_obj.id, COPOMap.po_id == po_map["PO1"].id))).scalar_one_or_none()
                if not copo:
                    s.add(COPOMap(co_id=co_obj.id, po_id=po_map["PO1"].id, weight=3, tenant_id=cid))
                
                copo2 = (await s.execute(select(COPOMap).where(COPOMap.co_id == co_obj.id, COPOMap.po_id == po_map["PO2"].id))).scalar_one_or_none()
                if not copo2:
                    s.add(COPOMap(co_id=co_obj.id, po_id=po_map["PO2"].id, weight=2, tenant_id=cid))
                
                copso = (await s.execute(select(COPSOMap).where(COPSOMap.co_id == co_obj.id, COPSOMap.pso_id == pso_map["PSO1"].id))).scalar_one_or_none()
                if not copso:
                    s.add(COPSOMap(co_id=co_obj.id, pso_id=pso_map["PSO1"].id, weight=3, tenant_id=cid))

        await s.flush()

        # 6. Students for 4 Batches (1st Year to 4th Year)
        batches = [
            (1, 2026, [("26CS001", "Aadhavan V"), ("26CS002", "Bhavana S"), ("26CS003", "Charan K")]),
            (2, 2025, [("25CS001", "Dinesh M"), ("25CS002", "Elango R"), ("25CS003", "Farida B")]),
            (3, 2024, [("24CS001", "Aarav Sharma"), ("24CS002", "Ananya Ramakrishnan"), ("24CS003", "Bhavya Patel"), ("24CS004", "Deepak Verma"), ("24CS005", "Divya Sundaram")]),
            (4, 2023, [("23CS001", "Gokul N"), ("23CS002", "Haritha P"), ("23CS003", "Imran A")]),
        ]

        for yr_num, batch_year, student_list in batches:
            sem_odd = (yr_num * 2) - 1
            sem_even = yr_num * 2

            crs_odd_code = [code for sem, code, _, _, _ in sem_courses_def if sem == sem_odd][0]
            crs_even_code = [code for sem, code, _, _, _ in sem_courses_def if sem == sem_even][0]
            
            crs_odd = course_objects[crs_odd_code]
            crs_even = course_objects[crs_even_code]

            for roll, name in student_list:
                st = (await s.execute(select(Student).where(Student.tenant_id == cid, Student.roll_no == roll))).scalar_one_or_none()
                if not st:
                    st = Student(regulation_id=reg_2024.id, roll_no=roll, name=name, tenant_id=cid)
                    s.add(st)
                    await s.flush()

                en_odd = (await s.execute(select(Enrollment).where(Enrollment.student_id == st.id, Enrollment.course_id == crs_odd.id))).scalar_one_or_none()
                if not en_odd:
                    s.add(Enrollment(student_id=st.id, course_id=crs_odd.id, term="2026-ODD", tenant_id=cid))

                en_even = (await s.execute(select(Enrollment).where(Enrollment.student_id == st.id, Enrollment.course_id == crs_even.id))).scalar_one_or_none()
                if not en_even:
                    s.add(Enrollment(student_id=st.id, course_id=crs_even.id, term="2026-EVEN", tenant_id=cid))

                co_odd_key = f"{crs_odd_code}_CO1"
                co_odd_obj = co_objects[co_odd_key]

                asm = (await s.execute(select(Assessment).where(Assessment.course_id == crs_odd.id, Assessment.name == f"CAT1-{crs_odd_code}"))).scalar_one_or_none()
                if not asm:
                    asm = Assessment(course_id=crs_odd.id, kind=AssessmentKind.INTERNAL_TEST, name=f"CAT1-{crs_odd_code}", term="2026-ODD", tenant_id=cid)
                    s.add(asm)
                    await s.flush()

                    q = Question(assessment_id=asm.id, co_id=co_odd_obj.id, number="Q1", max_marks=10, bloom=Bloom.K3, tenant_id=cid)
                    s.add(q)
                    await s.flush()
                else:
                    q = (await s.execute(select(Question).where(Question.assessment_id == asm.id))).scalars().first()

                if q:
                    existing_mark = (await s.execute(select(Mark).where(Mark.question_id == q.id, Mark.student_id == st.id))).scalar_one_or_none()
                    if not existing_mark:
                        s.add(Mark(question_id=q.id, student_id=st.id, marks=8.5, tenant_id=cid))

        # 7. Attainment Config
        cfg = (await s.execute(select(AttainmentConfig).where(AttainmentConfig.regulation_id == reg_2024.id))).scalar_one_or_none()
        if not cfg:
            s.add(AttainmentConfig(
                regulation_id=reg_2024.id,
                direct_weight=0.8,
                indirect_weight=0.2,
                target_level=2.0,
                tenant_id=cid
            ))

        # 8. CQI Action Items (1 APPROVED + 1 PENDING DRAFT)
        cqi_csb4 = (await s.execute(select(CQIAction).where(CQIAction.tenant_id == cid, CQIAction.target_code == "CO4"))).scalar_one_or_none()
        if not cqi_csb4:
            co4_obj = co_objects["CSB2101_CO4"]
            crs_csb = course_objects["CSB2101"]
            cqi1 = CQIAction(
                tenant_id=cid,
                regulation_id=reg_2024.id,
                term="2026-ODD",
                target_kind=CQITargetKind.CO,
                target_id=co4_obj.id,
                target_code="CO4",
                course_id=crs_csb.id,
                observed_level=1.80,
                target_level=2.00,
                diagnosis="Students showed weaker problem-solving scores in K5 level higher-order Bloom questions regarding graph algorithm optimizations.",
                action="Introduce 2 hands-on laboratory tutorial sessions focusing on Kruskal and Prim algorithm visualizers.",
                status=CQIStatus.APPROVED,
                approved_by=user.id,
                provider="nvidia"
            )
            s.add(cqi1)

        cqi_draft = (await s.execute(select(CQIAction).where(CQIAction.tenant_id == cid, CQIAction.target_code == "PO3"))).scalar_one_or_none()
        if not cqi_draft:
            po3_obj = po_map["PO3"]
            cqi2 = CQIAction(
                tenant_id=cid,
                regulation_id=reg_2024.id,
                term="2026-ODD",
                target_kind=CQITargetKind.PO,
                target_id=po3_obj.id,
                target_code="PO3",
                course_id=None,
                observed_level=1.65,
                target_level=2.00,
                diagnosis="PO3 (Design/Development of Solutions) attainment fell below the institutional target across 3rd-year design projects.",
                action="Mandate capstone software design pattern workshops using UML diagramming tools in Semester 5.",
                status=CQIStatus.DRAFT,  # PENDING REVIEW!
                approved_by=None,
                provider="groq"
            )
            s.add(cqi2)

        await s.commit()
        print("SUCCESS! Multi-Semester (Sem 1 to Sem 8), Multi-Year Students & CQI Actions (Approved + Pending Draft) seeded for R2024!")

if __name__ == "__main__":
    asyncio.run(seed_crescent())
