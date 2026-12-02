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
    admissions, administration, alumni, assessments, assignments, attainment, attendance, auth, campus_services, colleges, compliance, course_file, courses, cqi, curriculum, dashboard, diagnostics, enrollments, examinations, excel_sync, finance, health,
    institution, hr, library, lms, mappings, marks, org, outcomes, placements, reports, research, rubrics, saas, sis, students, surveys, timetable, users, ai, welfare, workflow,
)

from app.security import hash_password

# CampusPulse API Server - Updated for Step 1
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
            
            res_asm = await session.execute(text("PRAGMA table_info(assessments)"))
            asm_cols = [r[1] for r in res_asm.fetchall()]
            if asm_cols:
                if "component_type" not in asm_cols:
                    await session.execute(text("ALTER TABLE assessments ADD COLUMN component_type VARCHAR"))
                if "duration" not in asm_cols:
                    await session.execute(text("ALTER TABLE assessments ADD COLUMN duration VARCHAR"))
                if "instructions" not in asm_cols:
                    await session.execute(text("ALTER TABLE assessments ADD COLUMN instructions VARCHAR"))
            
            res_q = await session.execute(text("PRAGMA table_info(questions)"))
            q_cols = [r[1] for r in res_q.fetchall()]
            if q_cols:
                if "text" not in q_cols:
                    await session.execute(text("ALTER TABLE questions ADD COLUMN text TEXT"))
                if "section" not in q_cols:
                    await session.execute(text("ALTER TABLE questions ADD COLUMN section VARCHAR"))
                if "choice_group" not in q_cols:
                    await session.execute(text("ALTER TABLE questions ADD COLUMN choice_group VARCHAR"))
                if "unit" not in q_cols:
                    await session.execute(text("ALTER TABLE questions ADD COLUMN unit INTEGER"))

            res_atc = await session.execute(text("PRAGMA table_info(attainment_configs)"))
            atc_cols = [r[1] for r in res_atc.fetchall()]
            if atc_cols:
                atc_alters = {
                    "direct_scale": "ALTER TABLE attainment_configs ADD COLUMN direct_scale VARCHAR(20) NOT NULL DEFAULT 'discrete'",
                    "po_formula": "ALTER TABLE attainment_configs ADD COLUMN po_formula VARCHAR(30) NOT NULL DEFAULT 'weighted_avg'",
                    "po_direct_weight": "ALTER TABLE attainment_configs ADD COLUMN po_direct_weight FLOAT NOT NULL DEFAULT 0.8",
                    "po_indirect_weight": "ALTER TABLE attainment_configs ADD COLUMN po_indirect_weight FLOAT NOT NULL DEFAULT 0.2",
                    "indirect_method": "ALTER TABLE attainment_configs ADD COLUMN indirect_method VARCHAR(30) NOT NULL DEFAULT 'band_mean'",
                    "indirect_likert_max": "ALTER TABLE attainment_configs ADD COLUMN indirect_likert_max INTEGER NOT NULL DEFAULT 5",
                    "indirect_min_rating": "ALTER TABLE attainment_configs ADD COLUMN indirect_min_rating INTEGER NOT NULL DEFAULT 4",
                }
                for col_name, ddl in atc_alters.items():
                    if col_name not in atc_cols:
                        await session.execute(text(ddl))

            res_usr = await session.execute(text("PRAGMA table_info(users)"))
            usr_cols = [r[1] for r in res_usr.fetchall()]
            if usr_cols:
                usr_alters = {
                    "full_name": "ALTER TABLE users ADD COLUMN full_name VARCHAR(150)",
                    "phone": "ALTER TABLE users ADD COLUMN phone VARCHAR(40)",
                    "employee_code": "ALTER TABLE users ADD COLUMN employee_code VARCHAR(40)",
                    "department_id": "ALTER TABLE users ADD COLUMN department_id INTEGER REFERENCES departments(id)",
                    "designation": "ALTER TABLE users ADD COLUMN designation VARCHAR(120)",
                    "highest_qualification": "ALTER TABLE users ADD COLUMN highest_qualification VARCHAR(120)",
                    "specialization": "ALTER TABLE users ADD COLUMN specialization VARCHAR(150)",
                    "experience_years": "ALTER TABLE users ADD COLUMN experience_years FLOAT",
                    "date_of_joining": "ALTER TABLE users ADD COLUMN date_of_joining DATE",
                    "phd_awarded": "ALTER TABLE users ADD COLUMN phd_awarded BOOLEAN NOT NULL DEFAULT 0",
                    "net_set_qualified": "ALTER TABLE users ADD COLUMN net_set_qualified BOOLEAN NOT NULL DEFAULT 0",
                    "bed_ctet_qualified": "ALTER TABLE users ADD COLUMN bed_ctet_qualified BOOLEAN NOT NULL DEFAULT 0",
                }
                for col_name, ddl in usr_alters.items():
                    if col_name not in usr_cols:
                        await session.execute(text(ddl))

            res_prog = await session.execute(text("PRAGMA table_info(programs)"))
            prog_cols = [r[1] for r in res_prog.fetchall()]
            if prog_cols and "duration_years" not in prog_cols:
                await session.execute(text("ALTER TABLE programs ADD COLUMN duration_years INTEGER"))

            res_crs = await session.execute(text("PRAGMA table_info(courses)"))
            crs_cols = [r[1] for r in res_crs.fetchall()]
            if crs_cols and "syllabus" not in crs_cols:
                await session.execute(text("ALTER TABLE courses ADD COLUMN syllabus TEXT"))

            await session.commit()
        elif engine.dialect.name == "postgresql":
            from sqlalchemy import text
            pg_alters = [
                "ALTER TABLE IF EXISTS colleges ADD COLUMN IF NOT EXISTS logo_url TEXT",
                "ALTER TABLE IF EXISTS colleges ALTER COLUMN logo_url TYPE TEXT",
                "ALTER TABLE IF EXISTS colleges ADD COLUMN IF NOT EXISTS primary_color VARCHAR",
                "ALTER TABLE IF EXISTS colleges ADD COLUMN IF NOT EXISTS vision TEXT",
                "ALTER TABLE IF EXISTS colleges ADD COLUMN IF NOT EXISTS mission TEXT",
                "ALTER TABLE IF EXISTS questions ADD COLUMN IF NOT EXISTS choice_group VARCHAR",
                "ALTER TABLE IF EXISTS questions ADD COLUMN IF NOT EXISTS unit INTEGER",
                "ALTER TABLE IF EXISTS attainment_configs ADD COLUMN IF NOT EXISTS direct_scale VARCHAR(20) NOT NULL DEFAULT 'discrete'",
                "ALTER TABLE IF EXISTS attainment_configs ADD COLUMN IF NOT EXISTS po_formula VARCHAR(30) NOT NULL DEFAULT 'weighted_avg'",
                "ALTER TABLE IF EXISTS attainment_configs ADD COLUMN IF NOT EXISTS po_direct_weight DOUBLE PRECISION NOT NULL DEFAULT 0.8",
                "ALTER TABLE IF EXISTS attainment_configs ADD COLUMN IF NOT EXISTS po_indirect_weight DOUBLE PRECISION NOT NULL DEFAULT 0.2",
                "ALTER TABLE IF EXISTS attainment_configs ADD COLUMN IF NOT EXISTS indirect_method VARCHAR(30) NOT NULL DEFAULT 'band_mean'",
                "ALTER TABLE IF EXISTS attainment_configs ADD COLUMN IF NOT EXISTS indirect_likert_max INTEGER NOT NULL DEFAULT 5",
                "ALTER TABLE IF EXISTS attainment_configs ADD COLUMN IF NOT EXISTS indirect_min_rating INTEGER NOT NULL DEFAULT 4",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS full_name VARCHAR(150)",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS phone VARCHAR(40)",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS employee_code VARCHAR(40)",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS designation VARCHAR(120)",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS highest_qualification VARCHAR(120)",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS specialization VARCHAR(150)",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS experience_years DOUBLE PRECISION",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS date_of_joining DATE",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS phd_awarded BOOLEAN NOT NULL DEFAULT false",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS net_set_qualified BOOLEAN NOT NULL DEFAULT false",
                "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS bed_ctet_qualified BOOLEAN NOT NULL DEFAULT false",
                "ALTER TABLE IF EXISTS programs ADD COLUMN IF NOT EXISTS duration_years INTEGER",
                "ALTER TABLE IF EXISTS courses ADD COLUMN IF NOT EXISTS syllabus TEXT",
                "ALTER TABLE IF EXISTS courses DROP CONSTRAINT IF EXISTS uq_course_reg_code",
                "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_course_reg_code_sem') THEN ALTER TABLE courses ADD CONSTRAINT uq_course_reg_code_sem UNIQUE (regulation_id, code, semester); END IF; END $$;",
            ]
            for ddl in pg_alters:
                await session.execute(text(ddl))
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

        if s.is_dev:
            # Check if College exists (demo seeding runs only in dev/test/local environments)
            from app.models import College

            col = (await session.execute(select(College).where(College.code == "ALPHA"))).scalar_one_or_none()
            if col is None:
                col = College(
                    name="Alpha College of Engineering",
                    code="ALPHA",
                    vision="To be a premier institution of academic excellence, fostering innovation, ethics, and global technological leadership.",
                    mission="Provide rigorous outcome-based education, conduct high-impact research, and nurture ethical professionals serving societal needs.",
                )
                session.add(col)
                await session.flush()

            # Seed/Update iqac@obe.com with password 'pw'
            iqac_obe = (await session.execute(select(User).where(User.email == "iqac@obe.com"))).scalar_one_or_none()
            if iqac_obe is None:
                session.add(User(
                    email="iqac@obe.com",
                    password_hash=hash_password("pw"),
                    role=Role.IQAC,
                    college_id=col.id,
                    is_active=True,
                ))
            else:
                iqac_obe.password_hash = hash_password("pw")
                iqac_obe.role = Role.IQAC
                iqac_obe.college_id = col.id
                iqac_obe.is_active = True

            # Also ensure standard faculty and hod accounts
            u_hod = (await session.execute(select(User).where(User.email == "hod@alpha.edu"))).scalar_one_or_none()
            if u_hod is None:
                session.add(User(email="hod@alpha.edu", password_hash=hash_password("pw"), role=Role.HOD, college_id=col.id))
            else:
                u_hod.password_hash = hash_password("pw")

            u_fac = (await session.execute(select(User).where(User.email == "faculty@alpha.edu"))).scalar_one_or_none()
            if u_fac is None:
                session.add(User(email="faculty@alpha.edu", password_hash=hash_password("pw"), role=Role.FACULTY, college_id=col.id))
            else:
                u_fac.password_hash = hash_password("pw")

        await session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        from app.db import engine
        from app.models import Base
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        await seed_super_admin()
        from app.services.saas import seed_default_plans
        async with SessionFactory() as session:
            await seed_default_plans(session)
    except Exception:
        logger.exception("Failed to initialize database on startup")
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    assert_secure_config(settings)
    configure_logging()
    app = FastAPI(title="CampusPulse API", lifespan=lifespan)
    allow_origins = settings.effective_cors_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allow_origins,
        allow_origin_regex=settings.cors_origin_regex or None,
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
    app.include_router(excel_sync.router)
    app.include_router(admissions.router)
    app.include_router(attendance.router)
    app.include_router(finance.router)
    app.include_router(examinations.router)
    app.include_router(lms.router)
    app.include_router(placements.router)
    app.include_router(compliance.router)
    app.include_router(institution.router)
    app.include_router(sis.router)
    app.include_router(timetable.router)
    app.include_router(library.router)
    app.include_router(hr.router)
    app.include_router(campus_services.router)
    app.include_router(welfare.router)
    app.include_router(research.router)
    app.include_router(alumni.router)
    app.include_router(administration.router)
    app.include_router(saas.router)
    return app



app = create_app()
