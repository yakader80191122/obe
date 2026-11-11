import asyncio
import random
from sqlalchemy import select
from app.db import SessionFactory
from app.enums import AssessmentKind, Bloom, CoursePart, Role
from app.models import (
    CO, COPOMap, College, Course, Department, Enrollment, Mark,
    PO, Program, Question, Regulation, Student, Assessment, User
)

from app.main import ensure_sqlite_schema_up_to_date

async def seed_assessments_dummy():
    async with SessionFactory() as session:
        await ensure_sqlite_schema_up_to_date(session)
        print("[+] Seeding rich dummy Assessment Marks and Courses...")

        # Find or create a primary College
        colleges = (await session.execute(select(College))).scalars().all()
        if not colleges:
            col = College(name="Crescent Institute of Science & Tech", code="CRS09")
            session.add(col)
            await session.flush()
            colleges = [col]

        for col in colleges:
            cid = col.id
            print(f"\n---> Processing College: {col.name} (Tenant ID: {cid})")

            # 1. Ensure Department, Program, Regulation
            dept = (await session.execute(
                select(Department).where(Department.tenant_id == cid)
            )).scalars().first()
            if not dept:
                dept = Department(name="Computer Science & Engineering", code="CSE", tenant_id=cid)
                session.add(dept)
                await session.flush()

            prog = (await session.execute(
                select(Program).where(Program.tenant_id == cid)
            )).scalars().first()
            if not prog:
                prog = Program(department_id=dept.id, name="B.Tech Computer Science", tenant_id=cid)
                session.add(prog)
                await session.flush()

            reg = (await session.execute(
                select(Regulation).where(Regulation.tenant_id == cid)
            )).scalars().first()
            if not reg:
                reg = Regulation(program_id=prog.id, code="R2024", year=2024, tenant_id=cid)
                session.add(reg)
                await session.flush()

            # 2. Seed 3 Core Courses
            courses_data = [
                ("CS201", "Data Structures & Algorithms", 4, 3),
                ("CS202", "Database Management Systems", 4, 4),
                ("CS203", "Object Oriented Software Engineering", 3, 4),
            ]

            courses = []
            for code, title, credits_val, sem in courses_data:
                c = (await session.execute(
                    select(Course).where(Course.tenant_id == cid, Course.code == code)
                )).scalar_one_or_none()
                if not c:
                    c = Course(
                        regulation_id=reg.id,
                        code=code,
                        title=title,
                        credits=credits_val,
                        part=CoursePart.PART_III,
                        semester=sem,
                        tenant_id=cid
                    )
                    session.add(c)
                    await session.flush()
                courses.append(c)

            # 3. Seed Students & Enrollments
            students = []
            for i in range(1, 16):
                roll = f"24CS{i:03d}"
                st = (await session.execute(
                    select(Student).where(Student.tenant_id == cid, Student.roll_no == roll)
                )).scalar_one_or_none()
                if not st:
                    st = Student(
                        regulation_id=reg.id,
                        roll_no=roll,
                        name=f"Student {i:02d} - Batch 2024",
                        email=f"{roll.lower()}@crescent.edu",
                        tenant_id=cid
                    )
                    session.add(st)
                    await session.flush()
                students.append(st)

                # Enroll in all courses
                for course in courses:
                    enr = (await session.execute(
                        select(Enrollment).where(
                            Enrollment.tenant_id == cid,
                            Enrollment.student_id == st.id,
                            Enrollment.course_id == course.id,
                            Enrollment.term == "2026-Odd"
                        )
                    )).scalar_one_or_none()
                    if not enr:
                        session.add(Enrollment(
                            student_id=st.id,
                            course_id=course.id,
                            term="2026-Odd",
                            tenant_id=cid
                        ))

            await session.flush()

            # 4. Seed Course Outcomes & Assessments for each Course
            for course in courses:
                # COs
                cos = []
                for co_num in range(1, 6):
                    co_code = f"CO{co_num}"
                    co_obj = (await session.execute(
                        select(CO).where(CO.course_id == course.id, CO.code == co_code)
                    )).scalar_one_or_none()
                    if not co_obj:
                        co_obj = CO(
                            course_id=course.id,
                            code=co_code,
                            statement=f"Apply {course.title} principles for module {co_num}",
                            bloom=random.choice([Bloom.K2, Bloom.K3, Bloom.K4]),
                            tenant_id=cid
                        )
                        session.add(co_obj)
                        await session.flush()
                    cos.append(co_obj)

                # Assessments (CAT-1, CAT-2, SEE)
                assessments_info = [
                    ("Continuous Assessment Test 1 (CAT-1)", AssessmentKind.INTERNAL_TEST, "2026-Odd"),
                    ("Continuous Assessment Test 2 (CAT-2)", AssessmentKind.INTERNAL_TEST, "2026-Odd"),
                    ("Semester End Examination (SEE)", AssessmentKind.END_SEM, "2026-Odd"),
                ]

                for asm_name, asm_kind, asm_term in assessments_info:
                    asm = (await session.execute(
                        select(Assessment).where(
                            Assessment.course_id == course.id,
                            Assessment.name == asm_name,
                            Assessment.term == asm_term
                        )
                    )).scalar_one_or_none()

                    if not asm:
                        asm = Assessment(
                            course_id=course.id,
                            kind=asm_kind,
                            name=asm_name,
                            term=asm_term,
                            tenant_id=cid
                        )
                        session.add(asm)
                        await session.flush()

                    # Questions & CO Mapping based on College Exam Standards:
                    questions = []
                    if asm_name.startswith("Continuous Assessment Test 1"):
                        # CAT-1 covers Units 1 & 2 (CO1 & CO2) -> 50 Marks Total
                        q_configs = [
                            ("Q1", 10.0, cos[0]), # CO1
                            ("Q2", 15.0, cos[0]), # CO1
                            ("Q3", 10.0, cos[1]), # CO2
                            ("Q4", 15.0, cos[1]), # CO2
                        ]
                    elif asm_name.startswith("Continuous Assessment Test 2"):
                        # CAT-2 covers Units 3 & 4 (CO3 & CO4) -> 50 Marks Total
                        q_configs = [
                            ("Q1", 10.0, cos[2]), # CO3
                            ("Q2", 15.0, cos[2]), # CO3
                            ("Q3", 10.0, cos[3]), # CO4
                            ("Q4", 15.0, cos[3]), # CO4
                        ]
                    else:
                        # SEE covers full syllabus (CO1 to CO5) -> 100 Marks Total
                        q_configs = [
                            ("Q1", 20.0, cos[0]), # CO1
                            ("Q2", 20.0, cos[1]), # CO2
                            ("Q3", 20.0, cos[2]), # CO3
                            ("Q4", 20.0, cos[3]), # CO4
                            ("Q5", 20.0, cos[4]), # CO5
                        ]

                    for q_num, max_m, co_ref in q_configs:
                        q = (await session.execute(
                            select(Question).where(
                                Question.assessment_id == asm.id,
                                Question.number == q_num
                            )
                        )).scalar_one_or_none()
                        if not q:
                            q = Question(
                                assessment_id=asm.id,
                                co_id=co_ref.id,
                                number=q_num,
                                max_marks=max_m,
                                bloom=co_ref.bloom,
                                tenant_id=cid
                            )
                            session.add(q)
                            await session.flush()
                        questions.append(q)

                    # Student Marks
                    for st in students:
                        for q in questions:
                            m_existing = (await session.execute(
                                select(Mark).where(
                                    Mark.question_id == q.id,
                                    Mark.student_id == st.id
                                )
                            )).scalar_one_or_none()

                            if not m_existing:
                                # Generate realistic marks (60% to 95% of max marks)
                                obtained = round(random.uniform(0.6, 0.95) * q.max_marks, 1)
                                session.add(Mark(
                                    question_id=q.id,
                                    student_id=st.id,
                                    marks=obtained,
                                    tenant_id=cid
                                ))

            print(f"[+] Dummy data seeded for Course: {course.code} - {course.title}")

        await session.commit()
        print("\n[+] Seed finished! Added 3 Courses, 15 Students, COs, Assessments (CAT-1, CAT-2, SEE), and Marks!")

if __name__ == "__main__":
    asyncio.run(seed_assessments_dummy())
