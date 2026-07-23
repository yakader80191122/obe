from typing import Any

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Course, Student, User
from app.services.diagnostics import (
    compute_course_heatmap, compute_student_progress, generate_remediation_plan,
)
from app.tenancy import get_tenant_id, require_course_access, require_owned, require_roles

router = APIRouter(tags=["diagnostics"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


@router.get("/courses/{course_id}/diagnostics/heatmap")
async def get_course_heatmap(
    course_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> Any:
    await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course_id, user, tenant_id)
    report = await compute_course_heatmap(session, course_id, tenant_id)
    return {
        "course_id": report.course_id,
        "course_code": report.course_code,
        "course_title": report.course_title,
        "total_students": report.total_students,
        "at_risk_count": report.at_risk_count,
        "at_risk_students": report.at_risk_students,
        "bloom_averages": report.bloom_averages,
    }


@router.post("/courses/{course_id}/remediation/generate")
async def generate_remediation(
    course_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> Any:
    await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course_id, user, tenant_id)
    return await generate_remediation_plan(session, course_id, tenant_id)


@router.get("/students/{student_id}/progress")
async def get_student_progress_endpoint(
    student_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_staff),
) -> Any:
    await require_owned(session, Student, student_id, tenant_id)
    return await compute_student_progress(session, student_id, tenant_id)
