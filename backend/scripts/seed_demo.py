"""Seed a demo tenant so the outcomes + CO-PO/CO-PSO matrix UI has data to show.

Run from the backend/ directory (DB must be up and migrated first):
    .venv\\Scripts\\python -m scripts.seed_demo

Idempotent: if the demo college already exists it prints a notice and exits
without touching anything. Login afterwards as one of (all password "pw"):
    iqac@demo.edu (IQAC) · hod@demo.edu (HOD) · faculty@demo.edu (Faculty)

Note: the login endpoint validates email with pydantic EmailStr, which rejects
reserved TLDs like ".local" -- so demo addresses use ".edu".
"""
import asyncio

from sqlalchemy import select

from app.db import SessionFactory
from app.enums import AssessmentKind, Bloom, CoursePart, Role, SurveyKind, SurveyStatus
from app.models import (
    CO, COPOMap, COPSOMap, College, Course, CourseAssignment, Department,
    PO, PSO, Program, Regulation, User,
    Assessment, AttainmentConfig, Enrollment, Mark, Question, Student,
    Survey, SurveyAnswer, SurveyQuestion, SurveyResponse,
)

from app.security import hash_password

DEMO_COLLEGE_CODE = "DEMO"


async def seed() -> None:
    async with SessionFactory() as s:
        existing = (await s.execute(
            select(College).where(College.code == DEMO_COLLEGE_CODE)
        )).scalar_one_or_none()
        if existing is not None:
            print("Demo tenant already seeded (college code=DEMO). Nothing to do.")
            print("Login (all pw): iqac@demo.edu / hod@demo.edu / faculty@demo.edu")
            return

        # Tenant + a staff user scoped to it (college.id is the tenant_id).
        college = College(name="Demo Institute", code=DEMO_COLLEGE_CODE)
        s.add(college)
        await s.flush()
        cid = college.id

        # One staff user per role, all scoped to this tenant (all password "pw").
        faculty_user = User(email="faculty@demo.edu", password_hash=hash_password("pw"),
                            role=Role.FACULTY, college_id=cid)
        s.add_all([
            User(email="iqac@demo.edu", password_hash=hash_password("pw"),
                 role=Role.IQAC, college_id=cid),
            User(email="hod@demo.edu", password_hash=hash_password("pw"),
                 role=Role.HOD, college_id=cid),
            User(email="mc@demo.edu", password_hash=hash_password("pw"),
                 role=Role.MODULE_COORDINATOR, college_id=cid),
            User(email="bos@demo.edu", password_hash=hash_password("pw"),
                 role=Role.BOS, college_id=cid),
            faculty_user,
        ])
        await s.flush()

        # Org hierarchy: department -> program -> regulation.
        dept = Department(name="Computer Science", code="CSE", tenant_id=cid)
        s.add(dept)
        await s.flush()
        program = Program(department_id=dept.id, name="B.E. Computer Science", tenant_id=cid)
        s.add(program)
        await s.flush()
        reg = Regulation(program_id=program.id, code="R2021", year=2021, tenant_id=cid)
        s.add(reg)
        await s.flush()

        # Program outcomes + one PSO.
        pos = [
            PO(regulation_id=reg.id, code="PO1", statement="Engineering knowledge", tenant_id=cid),
            PO(regulation_id=reg.id, code="PO2", statement="Problem analysis", tenant_id=cid),
            PO(regulation_id=reg.id, code="PO3", statement="Design of solutions", tenant_id=cid),
        ]
        pso = PSO(regulation_id=reg.id, code="PSO1",
                  statement="Apply computing to domain problems", tenant_id=cid)
        s.add_all([*pos, pso])
        await s.flush()

        # A course with two course outcomes.
        course = Course(regulation_id=reg.id, code="CS101", title="Programming I",
                        credits=4, part=CoursePart.PART_III, semester=1, tenant_id=cid)
        s.add(course)
        await s.flush()
        co1 = CO(course_id=course.id, code="CO1", statement="Write and trace loops",
                 bloom=Bloom.K3, tenant_id=cid)
        co2 = CO(course_id=course.id, code="CO2", statement="Analyze algorithm complexity",
                 bloom=Bloom.K4, tenant_id=cid)
        s.add_all([co1, co2])
        await s.flush()

        # Assign the demo faculty user to the demo course.
        s.add(CourseAssignment(user_id=faculty_user.id, course_id=course.id, tenant_id=cid))

        # A few matrix weights, pre-filled, so both matrices render populated.
        s.add_all([
            COPOMap(co_id=co1.id, po_id=pos[0].id, weight=3, tenant_id=cid),
            COPOMap(co_id=co1.id, po_id=pos[1].id, weight=2, tenant_id=cid),
            COPOMap(co_id=co2.id, po_id=pos[2].id, weight=1, tenant_id=cid),
            COPSOMap(co_id=co1.id, pso_id=pso.id, weight=2, tenant_id=cid),
        ])

        # A student, enrollment, assessment + questions + one mark, so the
        # marks grid has data to show.
        student = Student(regulation_id=reg.id, roll_no="22CS001", name="Asha",
                          tenant_id=cid)
        s.add(student)
        await s.flush()
        s.add(Enrollment(student_id=student.id, course_id=course.id,
                         term="2024-ODD", tenant_id=cid))
        assessment = Assessment(course_id=course.id, kind=AssessmentKind.INTERNAL_TEST,
                                name="CT1", term="2024-ODD", tenant_id=cid)
        s.add(assessment)
        await s.flush()
        q1 = Question(assessment_id=assessment.id, co_id=co1.id, number="1",
                      max_marks=5, bloom=Bloom.K3, tenant_id=cid)
        q2 = Question(assessment_id=assessment.id, co_id=co2.id, number="2",
                      max_marks=10, bloom=Bloom.K4, tenant_id=cid)
        s.add_all([q1, q2])
        await s.flush()
        s.add(Mark(question_id=q1.id, student_id=student.id, marks=4, tenant_id=cid))

        student2 = Student(regulation_id=reg.id, roll_no="22CS002", name="Bala", tenant_id=cid)
        s.add(student2)
        await s.flush()
        s.add(Enrollment(student_id=student2.id, course_id=course.id,
                         term="2024-ODD", tenant_id=cid))
        ese = Assessment(course_id=course.id, kind=AssessmentKind.END_SEM,
                         name="ESE", term="2024-ODD", tenant_id=cid)
        s.add(ese)
        await s.flush()
        eq1 = Question(assessment_id=ese.id, co_id=co1.id, number="1",
                       max_marks=10, bloom=Bloom.K3, tenant_id=cid)
        eq2 = Question(assessment_id=ese.id, co_id=co2.id, number="2",
                       max_marks=10, bloom=Bloom.K4, tenant_id=cid)
        s.add_all([eq1, eq2])
        await s.flush()
        # internal q1(max5): Asha already 4; add Bala 3. end-sem: both students both COs.
        s.add_all([
            Mark(question_id=q1.id, student_id=student2.id, marks=3, tenant_id=cid),
            Mark(question_id=q2.id, student_id=student.id, marks=7, tenant_id=cid),
            Mark(question_id=q2.id, student_id=student2.id, marks=5, tenant_id=cid),
            Mark(question_id=eq1.id, student_id=student.id, marks=8, tenant_id=cid),
            Mark(question_id=eq1.id, student_id=student2.id, marks=6, tenant_id=cid),
            Mark(question_id=eq2.id, student_id=student.id, marks=9, tenant_id=cid),
            Mark(question_id=eq2.id, student_id=student2.id, marks=4, tenant_id=cid),
        ])
        s.add(AttainmentConfig(regulation_id=reg.id, direct_weight=0.8, indirect_weight=0.2, tenant_id=cid))

        # Add Demo Survey with responses
        survey = Survey(
            tenant_id=cid,
            title="CS101 Course Exit Survey",
            description="Student self-assessment of programming course outcomes",
            kind=SurveyKind.COURSE_EXIT,
            status=SurveyStatus.PUBLISHED,
            course_id=course.id,
            regulation_id=reg.id,
        )
        s.add(survey)
        await s.flush()
        sq1 = SurveyQuestion(survey_id=survey.id, prompt="Rate your confidence in writing loops (CO1)", co_id=co1.id, order=1)
        sq2 = SurveyQuestion(survey_id=survey.id, prompt="Rate your ability to analyze algorithm complexity (CO2)", co_id=co2.id, order=2)
        s.add_all([sq1, sq2])
        await s.flush()

        sresp1 = SurveyResponse(survey_id=survey.id, respondent_name="Asha", respondent_email="asha@demo.edu")
        sresp2 = SurveyResponse(survey_id=survey.id, respondent_name="Bala", respondent_email="bala@demo.edu")
        s.add_all([sresp1, sresp2])
        await s.flush()

        s.add_all([
            SurveyAnswer(response_id=sresp1.id, question_id=sq1.id, score=5),
            SurveyAnswer(response_id=sresp1.id, question_id=sq2.id, score=4),
            SurveyAnswer(response_id=sresp2.id, question_id=sq1.id, score=4),
            SurveyAnswer(response_id=sresp2.id, question_id=sq2.id, score=3),
        ])

        await s.commit()

        print("Seeded demo tenant.")
        print("  Login     : iqac@demo.edu / hod@demo.edu / faculty@demo.edu  (all pw)")
        print(f"  Outcomes  : http://localhost:3000/regulations/{reg.id}/outcomes")
        print(f"  CO matrix : http://localhost:3000/courses/{course.id}/matrix")
        print(f"  Marks     : http://localhost:3000/assessments/{assessment.id}/marks")
        print(f"  Attainment: http://localhost:3000/courses/{course.id}/attainment")
        print(f"  PO rollup : http://localhost:3000/regulations/{reg.id}/attainment")
        print(f"  CQI       : http://localhost:3000/regulations/{reg.id}/cqi")
        print("  Surveys   : http://localhost:3000/surveys")
        print("  Users     : http://localhost:3000/users")



if __name__ == "__main__":
    asyncio.run(seed())
