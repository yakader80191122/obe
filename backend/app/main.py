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
    assessments, assignments, attainment, auth, colleges, courses, cqi, dashboard, diagnostics, enrollments, health,
<<<<<<< HEAD
    mappings, marks, org, outcomes, reports, rubrics, students, surveys, users, ai,
=======
    mappings, marks, org, outcomes, reports, rubrics, students, users, ai, workflow,
>>>>>>> ccb75f7e2907877a9643e09cad2c13f5f492d187
)

from app.security import hash_password

logger = logging.getLogger(__name__)


async def seed_super_admin() -> None:
    s = get_settings()
    async with SessionFactory() as session:
        existing = (await session.execute(select(User).where(User.email == s.super_admin_email))).scalar_one_or_none()
        if existing is None:
            session.add(User(email=s.super_admin_email,
                             password_hash=hash_password(s.super_admin_password),
                             role=Role.SUPER_ADMIN, college_id=None))
        else:
            existing.password_hash = hash_password(s.super_admin_password)
            existing.is_active = True
        await session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await seed_super_admin()
    except Exception:
        logger.exception("Failed to seed super admin on startup")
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
    app.include_router(reports.router)
    app.include_router(diagnostics.router)
    app.include_router(dashboard.router)
    app.include_router(ai.router)
<<<<<<< HEAD
    app.include_router(surveys.router)
=======
    app.include_router(workflow.router)
>>>>>>> ccb75f7e2907877a9643e09cad2c13f5f492d187
    return app



app = create_app()
