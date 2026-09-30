import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.config import assert_secure_config, get_settings
from app.db import SessionFactory
from app.enums import Role
from app.logging import configure_logging
from app.models import User
from app.routers import (
    assessments, assignments, attainment, auth, colleges, course_file, courses, cqi, curriculum, dashboard, diagnostics, enrollments, health,
    mappings, marks, org, outcomes, reports, rubrics, students, surveys, users, ai, workflow,
)

from app.security import hash_password

logger = logging.getLogger(__name__)


async def ensure_sqlite_schema_up_to_date(session) -> None:
    try:
        from app.db import engine
        if engine.dialect.name == "sqlite":
            from sqlalchemy import text
            res = await session.execute(text("PRAGMA table_info(colleges)"))
            cols = [r[1] for r in res.fetchall()]
            if cols:
                if "logo_url" not in cols:
                    await session.execute(text("ALTER TABLE colleges ADD COLUMN logo_url VARCHAR"))
                if "primary_color" not in cols:
                    await session.execute(text("ALTER TABLE colleges ADD COLUMN primary_color VARCHAR"))
                await session.commit()
    except Exception as e:
        await session.rollback()
        logger.warning("Auto schema migration check skipped: %s", e)


async def seed_super_admin() -> None:
    s = get_settings()
    async with SessionFactory() as session:
        await ensure_sqlite_schema_up_to_date(session)
        existing = (await session.execute(select(User).where(User.email == s.super_admin_email))).scalar_one_or_none()
        if existing is None:
            session.add(User(email=s.super_admin_email,
                             password_hash=hash_password(s.super_admin_password),
                             role=Role.SUPER_ADMIN, college_id=None))
        else:
            existing.password_hash = hash_password(s.super_admin_password)
            existing.is_active = True

        # Check if College exists
        from app.enums import Bloom, CoursePart, SurveyKind, SurveyStatus
        from app.models import (
            PEO, PO, PSO, Assessment, AttainmentConfig, CO, COPOMap, College, Course,
            Department, Enrollment, Mark, POPEOMap, Program, Question, Regulation, Student, Survey, SurveyQuestion,
        )

        col = (await session.execute(select(College).where(College.code == "ALPHA"))).scalar_one_or_none()
        if col is None:
            col = College(name="Alpha College of Engineering", code="ALPHA")
            session.add(col)
            await session.flush()

            # Seed IQAC, HOD, Faculty users
            u1 = User(email="iqac@alpha.edu", password_hash=hash_password("password123"), role=Role.IQAC, college_id=col.id)
            u2 = User(email="hod@alpha.edu", password_hash=hash_password("password123"), role=Role.HOD, college_id=col.id)
            u3 = User(email="faculty@alpha.edu", password_hash=hash_password("password123"), role=Role.FACULTY, college_id=col.id)
            session.add_all([u1, u2, u3])
            await session.flush()

            # Seed Department & Program & Regulation
            dept = Department(name="Computer Science & Engineering", code="CS", tenant_id=col.id)
            session.add(dept)
            await session.flush()

            prog = Program(name="B.Sc. Computer Science", department_id=dept.id, tenant_id=col.id)
            session.add(prog)
            await session.flush()

            reg = Regulation(program_id=prog.id, code="RCS2024", year=2024, tenant_id=col.id)
            session.add(reg)
            await session.flush()

            # Attainment Config
            cfg = AttainmentConfig(
                regulation_id=reg.id,
                tenant_id=col.id,
                target_pct=60.0,
                l1_min=50.0,
                l2_min=60.0,
                l3_min=70.0,
                direct_weight=0.8,
                indirect_weight=0.2,
                target_level=2.0,
            )
            session.add(cfg)

            # Seed POs & PEOs
            po1 = PO(regulation_id=reg.id, code="PO1", statement="Computational Knowledge & Problem Solving", tenant_id=col.id)
            po2 = PO(regulation_id=reg.id, code="PO2", statement="Software System Design & Engineering Analysis", tenant_id=col.id)
            peo1 = PEO(regulation_id=reg.id, code="PEO1", statement="Demonstrate technical leadership in software engineering 3-5 years post-graduation", tenant_id=col.id)
            session.add_all([po1, po2, peo1])
            await session.flush()

            # Map PO -> PEO
            session.add(POPEOMap(po_id=po1.id, peo_id=peo1.id, tenant_id=col.id))

            # Courses
            c1 = Course(regulation_id=reg.id, code="CS101", title="Programming in Python", credits=4, part=CoursePart.PART_III, semester=1, tenant_id=col.id)
            c2 = Course(regulation_id=reg.id, code="CS102", title="Data Structures & Algorithms", credits=4, part=CoursePart.PART_III, semester=2, tenant_id=col.id)
            session.add_all([c1, c2])
            await session.flush()

            # COs
            co1 = CO(course_id=c1.id, code="CO1", statement="Understand Python syntax & logical control structures", bloom=Bloom.K2, tenant_id=col.id)
            co2 = CO(course_id=c1.id, code="CO2", statement="Implement algorithmic problem solving", bloom=Bloom.K3, tenant_id=col.id)
            session.add_all([co1, co2])
            await session.flush()

            # Map CO -> PO
            session.add_all([
                COPOMap(co_id=co1.id, po_id=po1.id, weight=3, tenant_id=col.id),
                COPOMap(co_id=co2.id, po_id=po2.id, weight=3, tenant_id=col.id),
            ])

            # Students & Assessment Marks
            st1 = Student(regulation_id=reg.id, roll_no="24CS001", name="Aarav Sharma", email="aarav@alpha.edu", tenant_id=col.id)
            st2 = Student(regulation_id=reg.id, roll_no="24CS002", name="Ananya Roy", email="ananya@alpha.edu", tenant_id=col.id)
            session.add_all([st1, st2])
            await session.flush()

            session.add_all([
                Enrollment(student_id=st1.id, course_id=c1.id, term="2024-Odd", tenant_id=col.id),
                Enrollment(student_id=st2.id, course_id=c1.id, term="2024-Odd", tenant_id=col.id),
            ])

            asm = Assessment(course_id=c1.id, kind="cat", name="CAT-1 Internal Exam", term="2024-Odd", tenant_id=col.id)
            session.add(asm)
            await session.flush()

            q1 = Question(assessment_id=asm.id, co_id=co1.id, number="Q1", max_marks=20.0, bloom=Bloom.K3, tenant_id=col.id)
            q2 = Question(assessment_id=asm.id, co_id=co2.id, number="Q2", max_marks=30.0, bloom=Bloom.K4, tenant_id=col.id)
            session.add_all([q1, q2])
            await session.flush()

            session.add_all([
                Mark(question_id=q1.id, student_id=st1.id, marks=18.0, tenant_id=col.id),
                Mark(question_id=q2.id, student_id=st1.id, marks=24.0, tenant_id=col.id),
                Mark(question_id=q1.id, student_id=st2.id, marks=14.0, tenant_id=col.id),
                Mark(question_id=q2.id, student_id=st2.id, marks=19.0, tenant_id=col.id),
            ])

            # Surveys
            s_exit = Survey(title="Course Exit Survey - CS101", description="Student feedback on Python course outcomes", kind=SurveyKind.COURSE_EXIT, status=SurveyStatus.PUBLISHED, course_id=c1.id, regulation_id=reg.id, tenant_id=col.id)
            s_alumni = Survey(title="Alumni Feedback Survey 2026", description="Alumni 3-year career evaluation", kind=SurveyKind.ALUMNI, status=SurveyStatus.PUBLISHED, regulation_id=reg.id, tenant_id=col.id)
            session.add_all([s_exit, s_alumni])
            await session.flush()

            session.add_all([
                SurveyQuestion(survey_id=s_exit.id, prompt="Rate your ability to apply Python control structures", co_id=co1.id, order=1),
                SurveyQuestion(survey_id=s_alumni.id, prompt="Rate how effectively your degree prepared you for software engineering leadership", peo_id=peo1.id, order=1),
            ])

        await session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        from app.db import engine
        from app.models import Base
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        await seed_super_admin()
    except Exception:
        logger.exception("Failed to initialize database on startup")
    yield


def create_app() -> FastAPI:
    assert_secure_config(get_settings())
    configure_logging()
    app = FastAPI(title="OBE Platform API", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(colleges.router)
    app.include_router(org.router)
    app.include_router(users.router)
    app.include_router(outcomes.router)
    app.include_router(courses.router)
    app.include_router(mappings.router)
    app.include_router(assignments.router)
    app.include_router(students.router)
    app.include_router(enrollments.router)
    app.include_router(assessments.router)
    app.include_router(rubrics.router)
    app.include_router(marks.router)
    app.include_router(attainment.router)
    app.include_router(cqi.router)
    app.include_router(curriculum.router)
    app.include_router(course_file.router)
    app.include_router(reports.router)
    app.include_router(diagnostics.router)
    app.include_router(dashboard.router)
    app.include_router(ai.router)
    app.include_router(surveys.router)
    app.include_router(workflow.router)
    return app



app = create_app()
