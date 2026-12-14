"""Examinations & Seating Arrangement Router (Multi-Tenant B2B SaaS).

Endpoints:
1. GET /examinations/halls - List exam halls with capacity
2. POST /examinations/halls - Register a new examination hall
3. GET /examinations/sessions - List examination timetable sessions
4. POST /examinations/sessions - Create an examination session
5. POST /examinations/paper/generate - Generate balanced question paper with Bloom & CO coverage
6. GET /examinations/paper/{id} - Retrieve generated question paper blueprint
7. POST /examinations/seating/generate - Run bipartite anti-cheating seating engine
8. GET /examinations/seating/{session_id}/halls/{hall_id} - Printable door seating chart & invigilator sheet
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
from app.models import Course, Student, User
from app.models.examinations import ExamHall, ExamSession, GeneratedExamPaper, SeatingAllocation
from app.services.exam_seating import generate_anti_cheating_seating
from app.services.question_paper_generator import generate_balanced_question_paper
from app.tenancy import get_tenant_id, require_owned, require_permission, require_roles, scoped

router = APIRouter(prefix="/examinations", tags=["examinations"])
_staff = require_roles(
    Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY, perm="examinations.manage"
)
_admin = require_roles(
    Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, perm="examinations.manage"
)
_reader = require_permission("examinations.manage", "examinations.view")


class ExamHallIn(BaseModel):
    hall_code: str = Field(..., min_length=1, max_length=50, description="e.g. 'LH-101'")
    name: str = Field(..., min_length=1, max_length=100, description="e.g. 'Lecture Hall 101'")
    rows: int = Field(5, ge=1, le=20)
    cols: int = Field(6, ge=1, le=20)
    seats_per_bench: int = Field(2, ge=1, le=3)


class ExamSessionIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="e.g. 'Nov/Dec 2026 End-Semester Exam'")
    session_date: date
    slot: str = Field("FN", description="'FN' or 'AN'")
    academic_year: str = Field("2026-2027")


class PaperGenerateIn(BaseModel):
    course_id: int
    title: str = "Semester End Examination"
    duration_minutes: int = 180
    max_marks: float = 100.0
    exam_session_id: int | None = None


class SeatingGenerateIn(BaseModel):
    exam_session_id: int
    hall_ids: list[int]
    course_ids: list[int]
    term: str = "2026-Odd"


# ==========================================
# 1. EXAM HALLS
# ==========================================
@router.get("/courses")
async def list_exam_courses(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_reader),
):
    """List tenant courses for examination paper blueprint & seating views."""
    courses = (
        await session.execute(
            scoped(select(Course), Course, tenant_id).order_by(Course.semester, Course.code)
        )
    ).scalars().all()
    return [
        {"id": c.id, "code": c.code, "title": c.title, "semester": c.semester}
        for c in courses
    ]


@router.get("/halls")
async def list_exam_halls(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_reader),
):
    """List all registered exam halls for the college."""
    stmt = scoped(select(ExamHall), ExamHall, tenant_id).order_by(ExamHall.hall_code)
    halls = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": h.id,
            "hall_code": h.hall_code,
            "name": h.name,
            "rows": h.rows,
            "cols": h.cols,
            "seats_per_bench": h.seats_per_bench,
            "total_benches": h.rows * h.cols,
            "total_capacity": h.rows * h.cols * h.seats_per_bench,
        }
        for h in halls
    ]


@router.post("/halls", status_code=status.HTTP_201_CREATED)
async def create_exam_hall(
    body: ExamHallIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_admin),
):
    """Register a new examination hall with row/col bench layout."""
    existing = (await session.execute(
        scoped(select(ExamHall), ExamHall, tenant_id).where(ExamHall.hall_code == body.hall_code.strip())
    )).scalar_one_or_none()

    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Hall code '{body.hall_code}' already exists in college registry")

    hall = ExamHall(
        tenant_id=tenant_id,
        hall_code=body.hall_code.strip(),
        name=body.name.strip(),
        rows=body.rows,
        cols=body.cols,
        seats_per_bench=body.seats_per_bench,
        total_capacity=body.rows * body.cols * body.seats_per_bench,
    )
    session.add(hall)
    await session.commit()
    await session.refresh(hall)
    return {
        "id": hall.id,
        "hall_code": hall.hall_code,
        "name": hall.name,
        "total_capacity": hall.total_capacity,
    }


# ==========================================
# 2. EXAM SESSIONS
# ==========================================
@router.get("/sessions")
async def list_exam_sessions(
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_reader),
):
    """List exam sessions for academic timetable."""
    stmt = scoped(select(ExamSession), ExamSession, tenant_id).where(
        ExamSession.academic_year == academic_year
    ).order_by(ExamSession.session_date.desc())
    sessions = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "session_date": s.session_date.isoformat(),
            "slot": s.slot,
            "academic_year": s.academic_year,
        }
        for s in sessions
    ]


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def create_exam_session(
    body: ExamSessionIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_admin),
):
    """Create an examination timetable session slot."""
    exam_sess = ExamSession(
        tenant_id=tenant_id,
        name=body.name.strip(),
        session_date=body.session_date,
        slot=body.slot.upper(),
        academic_year=body.academic_year,
    )
    session.add(exam_sess)
    await session.commit()
    await session.refresh(exam_sess)
    return {
        "id": exam_sess.id,
        "name": exam_sess.name,
        "session_date": exam_sess.session_date.isoformat(),
        "slot": exam_sess.slot,
    }


# ==========================================
# 3. AI QUESTION PAPER GENERATOR
# ==========================================
@router.post("/paper/generate", status_code=status.HTTP_201_CREATED)
async def generate_paper(
    body: PaperGenerateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Generate a balanced question paper blueprint conforming to course COs and Bloom levels."""
    await require_owned(session, Course, body.course_id, tenant_id)

    paper = await generate_balanced_question_paper(
        session=session,
        tenant_id=tenant_id,
        course_id=body.course_id,
        title=body.title,
        duration_minutes=body.duration_minutes,
        max_marks=body.max_marks,
        exam_session_id=body.exam_session_id,
    )
    return {
        "id": paper.id,
        "title": paper.title,
        "duration_minutes": paper.duration_minutes,
        "max_marks": paper.max_marks,
        "blueprint": paper.blueprint_json,
    }


@router.get("/papers")
async def list_generated_papers(
    course_id: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_reader),
):
    """List generated question paper blueprints for the college."""
    stmt = scoped(select(GeneratedExamPaper), GeneratedExamPaper, tenant_id)
    if course_id is not None:
        stmt = stmt.where(GeneratedExamPaper.course_id == course_id)
    papers = (
        await session.execute(stmt.order_by(GeneratedExamPaper.id.desc()).limit(30))
    ).scalars().all()
    return [
        {
            "id": p.id,
            "course_id": p.course_id,
            "title": p.title,
            "duration_minutes": p.duration_minutes,
            "max_marks": p.max_marks,
            "blueprint": p.blueprint_json,
        }
        for p in papers
    ]


@router.get("/paper/{paper_id}")
async def get_generated_paper(
    paper_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_reader),
):
    """Retrieve full generated question paper with printable blueprint."""
    paper = await require_owned(session, GeneratedExamPaper, paper_id, tenant_id)
    return {
        "id": paper.id,
        "title": paper.title,
        "duration_minutes": paper.duration_minutes,
        "max_marks": paper.max_marks,
        "blueprint": paper.blueprint_json,
    }


# ==========================================
# 4. ANTI-CHEATING SEATING ENGINE
# ==========================================
@router.post("/seating/generate")
async def generate_seating(
    body: SeatingGenerateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_admin),
):
    """Run anti-cheating alternate seating engine interleaving courses across halls."""
    try:
        result = await generate_anti_cheating_seating(
            session=session,
            tenant_id=tenant_id,
            exam_session_id=body.exam_session_id,
            hall_ids=body.hall_ids,
            course_ids=body.course_ids,
            term=body.term,
        )
        return result
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e))


@router.get("/seating/{session_id}/halls/{hall_id}")
async def get_hall_door_chart(
    session_id: int,
    hall_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_reader),
):
    """Fetch printable door chart and invigilator attendance sheet for a specific hall."""
    hall = await require_owned(session, ExamHall, hall_id, tenant_id)
    exam_sess = await require_owned(session, ExamSession, session_id, tenant_id)

    allocs = (await session.execute(
        scoped(select(SeatingAllocation), SeatingAllocation, tenant_id).where(
            SeatingAllocation.exam_session_id == session_id,
            SeatingAllocation.exam_hall_id == hall_id,
        ).order_by(SeatingAllocation.bench_no, SeatingAllocation.seat_position)
    )).scalars().all()

    seats_data = []
    for a in allocs:
        st = await require_owned(session, Student, a.student_id, tenant_id)
        c = await require_owned(session, Course, a.course_id, tenant_id)
        seats_data.append({
            "bench_no": a.bench_no,
            "position": a.seat_position,
            "roll_no": st.roll_no,
            "student_name": st.name,
            "course_code": c.code,
            "course_title": c.title,
        })

    return {
        "hall_code": hall.hall_code,
        "hall_name": hall.name,
        "session_name": exam_sess.name,
        "session_date": exam_sess.session_date.isoformat(),
        "slot": exam_sess.slot,
        "total_seated": len(seats_data),
        "seats": seats_data,
    }
