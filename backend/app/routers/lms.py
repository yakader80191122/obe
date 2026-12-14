"""Teaching-Learning & LMS Router (Multi-Tenant B2B SaaS).

Endpoints:
1. GET /lms/courses/{course_id}/lectures - List lecture delivery logs
2. POST /lms/courses/{course_id}/lectures - Record a new lecture delivery session
3. DELETE /lms/courses/{course_id}/lectures/{log_id} - Remove a lecture log
4. GET /lms/courses/{course_id}/progress - CO delivery progress & syllabus tracker
5. GET /lms/courses/{course_id}/materials - List course materials / lecture notes
6. POST /lms/courses/{course_id}/materials - Upload/link course digital material
7. DELETE /lms/courses/{course_id}/materials/{material_id} - Remove material
"""
from __future__ import annotations

from datetime import date
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import CO, Course, Enrollment, User
from app.models.lms import CourseMaterial, LectureDeliveryLog, MaterialType, PedagogyType
from app.services.lms import calculate_co_delivery_progress
from app.tenancy import get_tenant_id, require_owned, require_permission, require_roles, scoped

router = APIRouter(prefix="/lms", tags=["lms"])
_staff = require_roles(
    Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY, perm="lms.manage"
)
_reader = require_permission("lms.manage", "lms.view")


class LectureLogCreateIn(BaseModel):
    term: str = Field("2026-Odd", min_length=1, max_length=50)
    lecture_no: int = Field(..., ge=1)
    delivery_date: date
    unit: int = Field(1, ge=1, le=10)
    topic: str = Field(..., min_length=1, max_length=255)
    co_id: int | None = None
    pedagogy: PedagogyType = PedagogyType.CHALK_AND_TALK
    duration_minutes: int = Field(60, ge=15, le=360)
    remarks: str | None = None


class CourseMaterialCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    unit: int = Field(1, ge=1, le=10)
    co_id: int | None = None
    material_type: MaterialType = MaterialType.LECTURE_NOTES
    file_url: str | None = None
    external_link: str | None = None
    description: str | None = None


# ==========================================
# 0. COURSE REGISTRY FOR ALL LMS ROLES
# ==========================================
@router.get("/courses")
async def list_lms_courses(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_reader),
):
    """List available courses for LMS across all academic staff and student/parent portals."""
    linked_sid = getattr(user, "_linked_student_id", None)
    portal_scope = getattr(user, "_portal_scope", None)
    stmt = scoped(select(Course), Course, tenant_id).order_by(Course.semester, Course.code)
    if portal_scope in ("STUDENT", "PARENT") and linked_sid:
        enr_course_ids = select(Enrollment.course_id).where(
            Enrollment.tenant_id == tenant_id,
            Enrollment.student_id == linked_sid,
        )
        enrolled_courses = (
            await session.execute(stmt.where(Course.id.in_(enr_course_ids)))
        ).scalars().all()
        if enrolled_courses:
            return [
                {"id": c.id, "code": c.code, "title": c.title, "semester": c.semester}
                for c in enrolled_courses
            ]
    courses = (await session.execute(stmt)).scalars().all()
    return [
        {"id": c.id, "code": c.code, "title": c.title, "semester": c.semester}
        for c in courses
    ]


@router.get("/courses/{course_id}/cos")
async def list_lms_course_cos(
    course_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_reader),
):
    """List Course Outcomes for a course inside LMS & Lesson Plans."""
    await require_owned(session, Course, course_id, tenant_id)
    cos = (
        await session.execute(
            scoped(select(CO), CO, tenant_id)
            .where(CO.course_id == course_id)
            .order_by(CO.code)
        )
    ).scalars().all()
    return [
        {"id": c.id, "code": c.code, "statement": c.statement, "bloom": c.bloom.value}
        for c in cos
    ]


# ==========================================
# 1. LECTURE DELIVERY LOGS
# ==========================================
@router.get("/courses/{course_id}/lectures")
async def list_lecture_logs(
    course_id: int,
    term: str = Query("2026-Odd"),
    unit: int | None = Query(None),
    co_id: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_reader),
):
    """List lecture delivery logs for a course."""
    await require_owned(session, Course, course_id, tenant_id)

    stmt = scoped(select(LectureDeliveryLog), LectureDeliveryLog, tenant_id).where(
        LectureDeliveryLog.course_id == course_id,
        LectureDeliveryLog.term == term,
    )
    if unit is not None:
        stmt = stmt.where(LectureDeliveryLog.unit == unit)
    if co_id is not None:
        stmt = stmt.where(LectureDeliveryLog.co_id == co_id)

    stmt = stmt.order_by(LectureDeliveryLog.lecture_no)
    logs = (await session.execute(stmt)).scalars().all()

    # Pre-fetch COs for code mapping
    cos = (await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == course_id)
    )).scalars().all()
    co_map = {c.id: c.code for c in cos}

    return [
        {
            "id": log.id,
            "course_id": log.course_id,
            "faculty_id": log.faculty_id,
            "term": log.term,
            "lecture_no": log.lecture_no,
            "delivery_date": log.delivery_date.isoformat(),
            "unit": log.unit,
            "topic": log.topic,
            "co_id": log.co_id,
            "co_code": co_map.get(log.co_id) if log.co_id else None,
            "pedagogy": log.pedagogy.value if hasattr(log.pedagogy, "value") else str(log.pedagogy),
            "duration_minutes": log.duration_minutes,
            "remarks": log.remarks,
        }
        for log in logs
    ]


@router.post("/courses/{course_id}/lectures", status_code=status.HTTP_201_CREATED)
async def create_lecture_log(
    course_id: int,
    body: LectureLogCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Record a completed classroom lecture delivery log."""
    await require_owned(session, Course, course_id, tenant_id)

    if body.co_id:
        co = await require_owned(session, CO, body.co_id, tenant_id)
        if co.course_id != course_id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "CO does not belong to this course")

    log = LectureDeliveryLog(
        tenant_id=tenant_id,
        course_id=course_id,
        faculty_id=user.id,
        term=body.term,
        lecture_no=body.lecture_no,
        delivery_date=body.delivery_date,
        unit=body.unit,
        topic=body.topic.strip(),
        co_id=body.co_id,
        pedagogy=body.pedagogy,
        duration_minutes=body.duration_minutes,
        remarks=body.remarks.strip() if body.remarks else None,
    )
    session.add(log)
    await session.commit()
    await session.refresh(log)

    return {
        "id": log.id,
        "course_id": log.course_id,
        "lecture_no": log.lecture_no,
        "topic": log.topic,
        "delivery_date": log.delivery_date.isoformat(),
    }


@router.delete("/courses/{course_id}/lectures/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lecture_log(
    course_id: int,
    log_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Delete a lecture delivery log."""
    await require_owned(session, Course, course_id, tenant_id)
    log = await require_owned(session, LectureDeliveryLog, log_id, tenant_id)
    if log.course_id != course_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lecture log not found for this course")

    await session.delete(log)
    await session.commit()
    return None


# ==========================================
# 2. CO DELIVERY PROGRESS
# ==========================================
@router.get("/courses/{course_id}/progress")
async def get_co_progress(
    course_id: int,
    term: str = Query("2026-Odd"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_reader),
):
    """Fetch CO delivery progress and syllabus coverage metrics."""
    return await calculate_co_delivery_progress(
        session=session,
        tenant_id=tenant_id,
        course_id=course_id,
        term=term,
    )


# ==========================================
# 3. DIGITAL COURSE MATERIALS
# ==========================================
@router.get("/courses/{course_id}/materials")
async def list_course_materials(
    course_id: int,
    unit: int | None = Query(None),
    co_id: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_reader),
):
    """List digital learning resources and lecture notes for a course."""
    await require_owned(session, Course, course_id, tenant_id)

    stmt = scoped(select(CourseMaterial), CourseMaterial, tenant_id).where(
        CourseMaterial.course_id == course_id
    )
    if unit is not None:
        stmt = stmt.where(CourseMaterial.unit == unit)
    if co_id is not None:
        stmt = stmt.where(CourseMaterial.co_id == co_id)

    stmt = stmt.order_by(CourseMaterial.unit, CourseMaterial.title)
    materials = (await session.execute(stmt)).scalars().all()

    cos = (await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == course_id)
    )).scalars().all()
    co_map = {c.id: c.code for c in cos}

    return [
        {
            "id": m.id,
            "course_id": m.course_id,
            "title": m.title,
            "unit": m.unit,
            "co_id": m.co_id,
            "co_code": co_map.get(m.co_id) if m.co_id else None,
            "material_type": m.material_type.value if hasattr(m.material_type, "value") else str(m.material_type),
            "file_url": m.file_url,
            "external_link": m.external_link,
            "description": m.description,
            "created_at": m.created_at.isoformat() if hasattr(m, "created_at") and m.created_at else None,
        }
        for m in materials
    ]


@router.post("/courses/{course_id}/materials", status_code=status.HTTP_201_CREATED)
async def create_course_material(
    course_id: int,
    body: CourseMaterialCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Upload or link digital lecture material tagged to a Course Outcome."""
    await require_owned(session, Course, course_id, tenant_id)

    if body.co_id:
        co = await require_owned(session, CO, body.co_id, tenant_id)
        if co.course_id != course_id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "CO does not belong to this course")

    mat = CourseMaterial(
        tenant_id=tenant_id,
        course_id=course_id,
        uploaded_by=user.id,
        title=body.title.strip(),
        unit=body.unit,
        co_id=body.co_id,
        material_type=body.material_type,
        file_url=body.file_url.strip() if body.file_url else None,
        external_link=body.external_link.strip() if body.external_link else None,
        description=body.description.strip() if body.description else None,
    )
    session.add(mat)
    await session.commit()
    await session.refresh(mat)

    return {
        "id": mat.id,
        "course_id": mat.course_id,
        "title": mat.title,
        "material_type": mat.material_type.value if hasattr(mat.material_type, "value") else str(mat.material_type),
    }


@router.delete("/courses/{course_id}/materials/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_course_material(
    course_id: int,
    material_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Delete a course material."""
    await require_owned(session, Course, course_id, tenant_id)
    mat = await require_owned(session, CourseMaterial, material_id, tenant_id)
    if mat.course_id != course_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Material not found for this course")

    await session.delete(mat)
    await session.commit()
    return None
