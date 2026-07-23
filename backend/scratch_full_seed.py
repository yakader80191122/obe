import asyncio
from sqlalchemy import select
from app.db import SessionFactory
from app.models import (
    College, User, Department, Program, Regulation, Course, CO, PO,
    COPOMap, Student, Enrollment, Assessment, Question, Mark, CQIAction
)
from app.security import hash_password
from app.enums import Role, CoursePart, Bloom, AssessmentKind, CQIStatus, CQITargetKind

async def seed():
    async with SessionFactory() as session:
        print("[+] Seeding Live Database with Rich Test Data...")
        
        # 1. Fetch or create Cresent Institute
        col = (await session.execute(select(College).where(College.code == "CRS09"))).scalar_one_or_none()
        if col is None:
            col = College(name="Cresent Institute of Technology", code="CRS09")
            session.add(col)
            await session.flush()
        
        cid = col.id
        print(f"Target College: ID #{cid} ({col.name})")

        # 2. Users - using crescentadmin@obe.com
        pwd = hash_password("password123")
        iqac = (await session.execute(select(User).where(User.email == "crescentadmin@obe.com"))).scalar_one_or_none()
        if iqac is None:
            iqac = User(email="crescentadmin@obe.com", password_hash=pwd, role=Role.IQAC, college_id=cid)
            session.add(iqac)
        else:
            iqac.password_hash = pwd
            iqac.college_id = cid
            iqac.role = Role.IQAC
            iqac.is_active = True
        
        hod = (await session.execute(select(User).where(User.email == "hod.cs@cresent.edu"))).scalar_one_or_none()
        if hod is None:
            hod = User(email="hod.cs@cresent.edu", password_hash=pwd, role=Role.HOD, college_id=cid)
            session.add(hod)
            
        fac = (await session.execute(select(User).where(User.email == "faculty.python@cresent.edu"))).scalar_one_or_none()
        if fac is None:
            fac = User(email="faculty.python@cresent.edu", password_hash=pwd, role=Role.FACULTY, college_id=cid)
            session.add(fac)
            
        await session.flush()

        # 3. Department
        dept = (await session.execute(select(Department).where(Department.tenant_id == cid, Department.code == "CS"))).scalar_one_or_none()
        if dept is None:
            dept = Department(name="Computer Science & Engineering", code="CS", tenant_id=cid)
            session.add(dept)
            await session.flush()

        # 4. Program
        prog = (await session.execute(select(Program).where(Program.tenant_id == cid, Program.name == "B.Sc. Computer Science"))).scalar_one_or_none()
        if prog is None:
            prog = Program(name="B.Sc. Computer Science", department_id=dept.id, tenant_id=cid)
            session.add(prog)
            await session.flush()

        # 5. Regulation
        reg = (await session.execute(select(Regulation).where(Regulation.tenant_id == cid, Regulation.code == "RCS2024"))).scalar_one_or_none()
        if reg is None:
            reg = Regulation(program_id=prog.id, code="RCS2024", year=2024, tenant_id=cid)
            session.add(reg)
            await session.flush()

        # 6. Courses
        c1 = (await session.execute(select(Course).where(Course.tenant_id == cid, Course.code == "CS101"))).scalar_one_or_none()
        if c1 is None:
            c1 = Course(regulation_id=reg.id, code="CS101", title="Programming in Python", credits=4, part=CoursePart.PART_III, semester=1, tenant_id=cid)
            session.add(c1)
            await session.flush()

        c2 = (await session.execute(select(Course).where(Course.tenant_id == cid, Course.code == "CS102"))).scalar_one_or_none()
        if c2 is None:
            c2 = Course(regulation_id=reg.id, code="CS102", title="Data Structures & Algorithms", credits=4, part=CoursePart.PART_III, semester=2, tenant_id=cid)
            session.add(c2)
            await session.flush()

        # 7. COs & POs
        co1 = (await session.execute(select(CO).where(CO.tenant_id == cid, CO.course_id == c1.id, CO.code == "CO1"))).scalar_one_or_none()
        if co1 is None:
            co1 = CO(course_id=c1.id, code="CO1", statement="Understand Python syntax & control statements", bloom=Bloom.K2, tenant_id=cid)
            session.add(co1)
            await session.flush()

        co2 = (await session.execute(select(CO).where(CO.tenant_id == cid, CO.course_id == c1.id, CO.code == "CO2"))).scalar_one_or_none()
        if co2 is None:
            co2 = CO(course_id=c1.id, code="CO2", statement="Apply object-oriented design & data structures", bloom=Bloom.K3, tenant_id=cid)
            session.add(co2)
            await session.flush()

        po1 = (await session.execute(select(PO).where(PO.tenant_id == cid, PO.regulation_id == reg.id, PO.code == "PO1"))).scalar_one_or_none()
        if po1 is None:
            po1 = PO(regulation_id=reg.id, code="PO1", statement="Computational Knowledge & Logic", tenant_id=cid)
            session.add(po1)
            await session.flush()

        # 8. COPOMap
        copo = (await session.execute(select(COPOMap).where(COPOMap.tenant_id == cid, COPOMap.co_id == co1.id, COPOMap.po_id == po1.id))).scalar_one_or_none()
        if copo is None:
            copo = COPOMap(co_id=co1.id, po_id=po1.id, weight=3, tenant_id=cid)
            session.add(copo)

        # 9. Students
        stus = []
        for r, n in [("24CS001", "Aarav Sharma"), ("24CS002", "Ananya Roy"), ("24CS003", "Vikram Malhotra"), ("24CS004", "Diya Patel")]:
            s = (await session.execute(select(Student).where(Student.tenant_id == cid, Student.roll_no == r))).scalar_one_or_none()
            if s is None:
                s = Student(roll_no=r, name=n, regulation_id=reg.id, tenant_id=cid)
                session.add(s)
                await session.flush()
            stus.append(s)

        # Enrollments
        for s in stus:
            e = (await session.execute(select(Enrollment).where(Enrollment.tenant_id == cid, Enrollment.student_id == s.id, Enrollment.course_id == c1.id))).scalar_one_or_none()
            if e is None:
                session.add(Enrollment(student_id=s.id, course_id=c1.id, term="2026-Odd", tenant_id=cid))

        # 10. Assessment & Questions
        asm = (await session.execute(select(Assessment).where(Assessment.tenant_id == cid, Assessment.course_id == c1.id, Assessment.name == "CAT-1"))).scalar_one_or_none()
        if asm is None:
            asm = Assessment(course_id=c1.id, kind=AssessmentKind.INTERNAL_TEST, name="CAT-1", term="2026-Odd", tenant_id=cid)
            session.add(asm)
            await session.flush()

            q1 = Question(assessment_id=asm.id, co_id=co1.id, number="Q1a", max_marks=10.0, bloom=Bloom.K3, tenant_id=cid)
            q2 = Question(assessment_id=asm.id, co_id=co2.id, number="Q1b", max_marks=20.0, bloom=Bloom.K4, tenant_id=cid)
            session.add_all([q1, q2])
            await session.flush()

            # Marks (High and low to test remediation)
            session.add_all([
                Mark(question_id=q1.id, student_id=stus[0].id, marks=9.0, tenant_id=cid),
                Mark(question_id=q2.id, student_id=stus[0].id, marks=18.0, tenant_id=cid),
                Mark(question_id=q1.id, student_id=stus[1].id, marks=3.5, tenant_id=cid),
                Mark(question_id=q2.id, student_id=stus[1].id, marks=7.0, tenant_id=cid),
                Mark(question_id=q1.id, student_id=stus[2].id, marks=8.0, tenant_id=cid),
                Mark(question_id=q2.id, student_id=stus[2].id, marks=16.0, tenant_id=cid),
            ])

        # 11. CQI Action Plan
        cqi = (await session.execute(select(CQIAction).where(CQIAction.tenant_id == cid, CQIAction.regulation_id == reg.id))).scalar_one_or_none()
        if cqi is None:
            session.add(CQIAction(
                regulation_id=reg.id,
                term="2026-Odd",
                target_kind=CQITargetKind.CO,
                target_id=co2.id,
                target_code="CO2",
                course_id=c1.id,
                observed_level=52.5,
                target_level=70.0,
                diagnosis="Low attainment in CO2 (Analyze) for CS101: Programming in Python (52.5% vs 70.0% target).",
                action="Conduct 2 mandatory Python OOP lab tutorials & peer-assisted code reviews.",
                status=CQIStatus.DRAFT,
                tenant_id=cid,
            ))

        await session.commit()
        print("[SUCCESS] Live Database Seed Completed Successfully!")

if __name__ == "__main__":
    asyncio.run(seed())
