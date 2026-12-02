"""Attendance Management & Statutory Alerts Router (Multi-Tenant SaaS Module).

Endpoints:
1. GET /attendance/config - Get college attendance threshold configuration
2. PUT /attendance/config - Update college attendance threshold (IQAC only)
3. POST /attendance/sessions - Record daily / timetable class attendance session
4. GET /attendance/courses/{course_id}/sessions - List past attendance sessions
5. GET /attendance/courses/{course_id}/roster - Get student cumulative attendance percentages and status
6. GET /attendance/alerts - Get list of students falling below attendance threshold (< 75%)
7. GET /attendance/students/{student_id} - Student cumulative attendance across all enrolled courses
"""
from __future__ import annotations

import csv
from datetime import date
import io
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Course, Enrollment, Student, User
from app.models.attendance import AttendanceConfig, AttendanceRecord, AttendanceSession
from app.services.attendance import (
    get_attendance_alerts,
    get_course_attendance_roster,
    get_or_create_attendance_config,
    record_attendance_session,
    update_attendance_config,
)
from app.services.saas import record_audit_log
from app.tenancy import get_tenant_id, require_course_access, require_owned, require_roles, scoped

router = APIRouter(prefix="/attendance", tags=["attendance"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY, perm="attendance.sessions.manage")
_admin = require_roles(Role.IQAC, perm="attendance.sessions.manage")


class AttendanceConfigIn(BaseModel):
    threshold_pct: float = Field(..., ge=50.0, le=100.0)
    condonation_min_pct: float = Field(..., ge=40.0, le=95.0)


class StudentAttendanceItem(BaseModel):
    student_id: int
    status: str = Field(..., description="PRESENT, ABSENT, ON_DUTY, LATE")
    remarks: str | None = None


class SessionRecordIn(BaseModel):
    course_id: int
    date: date
    slot: str = Field(..., description="e.g. 'Hour 1 (09:00 - 10:00)'")
    term: str = "2026-Odd"
    topic: str | None = None
    records: list[StudentAttendanceItem]


class BiometricCsvImportIn(BaseModel):
    course_id: int
    date: date
    slot: str = "Biometric Sync"
    term: str = "2026-Odd"
    topic: str | None = "Biometric / RFID CSV Import"
    csv_text: str = Field(min_length=3)


@router.get("/config")
async def get_config(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Get college-wide attendance rules."""
    cfg = await get_or_create_attendance_config(session, tenant_id)
    return {
        "tenant_id": cfg.tenant_id,
        "threshold_pct": cfg.threshold_pct,
        "condonation_min_pct": cfg.condonation_min_pct,
    }


@router.put("/config")
async def put_config(
    body: AttendanceConfigIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_admin),
):
    """Update college-wide attendance threshold rules (IQAC only)."""
    if body.condonation_min_pct >= body.threshold_pct:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Condonation minimum percentage must be lower than mandatory threshold percentage",
        )
    cfg = await update_attendance_config(session, tenant_id, body.threshold_pct, body.condonation_min_pct)
    return {
        "tenant_id": cfg.tenant_id,
        "threshold_pct": cfg.threshold_pct,
        "condonation_min_pct": cfg.condonation_min_pct,
    }


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def create_attendance_session(
    body: SessionRecordIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Record lecture attendance for a course."""
    await require_course_access(session, body.course_id, user, tenant_id)

    record_items = [{"student_id": r.student_id, "status": r.status, "remarks": r.remarks} for r in body.records]
    sess = await record_attendance_session(
        session=session,
        tenant_id=tenant_id,
        faculty_id=user.id,
        course_id=body.course_id,
        session_date=body.date,
        slot=body.slot,
        term=body.term,
        topic=body.topic,
        records=record_items,
    )
    return {
        "session_id": sess.id,
        "course_id": sess.course_id,
        "date": sess.date.isoformat(),
        "slot": sess.slot,
        "records_count": len(sess.records),
        "status": "success",
    }


@router.get("/courses/{course_id}/sessions")
async def list_course_sessions(
    course_id: int,
    term: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """List all recorded sessions for a specific course."""
    await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course_id, user, tenant_id)

    stmt = scoped(select(AttendanceSession), AttendanceSession, tenant_id).where(
        AttendanceSession.course_id == course_id
    )
    if term:
        stmt = stmt.where(AttendanceSession.term == term)

    sessions = (await session.execute(stmt.order_by(AttendanceSession.date.desc(), AttendanceSession.id.desc()))).scalars().all()
    return [
        {
            "id": s.id,
            "date": s.date.isoformat(),
            "slot": s.slot,
            "term": s.term,
            "topic": s.topic,
            "faculty_id": s.faculty_id,
            "total_marked": len(s.records),
            "present_count": sum(1 for r in s.records if r.status in ("PRESENT", "ON_DUTY")),
            "absent_count": sum(1 for r in s.records if r.status == "ABSENT"),
        }
        for s in sessions
    ]


@router.get("/courses/{course_id}/roster")
async def get_course_roster_attendance(
    course_id: int,
    term: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Get cumulative attendance statistics and eligibility status for every student in a course."""
    await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course_id, user, tenant_id)

    roster = await get_course_attendance_roster(session, tenant_id, course_id, term)
    return roster


@router.get("/alerts")
async def get_alerts(
    department_id: int | None = Query(None),
    term: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Get low attendance warning alerts across all courses (< 75%)."""
    alerts = await get_attendance_alerts(session, tenant_id, department_id, term)
    return alerts


@router.get("/students/{student_id}")
async def get_student_attendance(
    student_id: int,
    term: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Get student attendance breakdown across all their enrolled courses."""
    st = await require_owned(session, Student, student_id, tenant_id)
    cfg = await get_or_create_attendance_config(session, tenant_id)

    # Fetch all enrollments for this student
    enr_stmt = scoped(select(Enrollment), Enrollment, tenant_id).where(Enrollment.student_id == student_id)
    if term:
        enr_stmt = enr_stmt.where(Enrollment.term == term)

    enrollments = (await session.execute(enr_stmt)).scalars().all()
    courses_breakdown = []

    for enr in enrollments:
        roster = await get_course_attendance_roster(session, tenant_id, enr.course_id, term)
        st_match = next((s for s in roster["students"] if s["student_id"] == student_id), None)
        if st_match:
            courses_breakdown.append({
                "course_id": roster["course_id"],
                "course_code": roster["course_code"],
                "course_title": roster["course_title"],
                "total_sessions": st_match["total_sessions"],
                "present_count": st_match["present_count"],
                "absent_count": st_match["absent_count"],
                "on_duty_count": st_match["on_duty_count"],
                "late_count": st_match["late_count"],
                "attendance_pct": st_match["attendance_pct"],
                "status": st_match["status"],
            })

    total_sessions = sum(c["total_sessions"] for c in courses_breakdown)
    total_present = sum(c["present_count"] for c in courses_breakdown)
    overall_pct = round((total_present / total_sessions) * 100.0, 2) if total_sessions > 0 else 100.0

    return {
        "student_id": st.id,
        "roll_no": st.roll_no,
        "name": st.name,
        "email": st.email,
        "threshold_pct": cfg.threshold_pct,
        "overall_attendance_pct": overall_pct,
        "overall_status": "ELIGIBLE" if overall_pct >= cfg.threshold_pct else ("CONDONATION_RISK" if overall_pct >= cfg.condonation_min_pct else "DETAINED"),
        "courses": courses_breakdown,
    }


def _normalize_biometric_status(raw: str) -> str:
    val = (raw or "").strip().upper()
    if val in {"P", "PRESENT", "IN", "1", "OK"}:
        return "PRESENT"
    if val in {"A", "ABSENT", "OUT", "0"}:
        return "ABSENT"
    if val in {"OD", "ON_DUTY", "ON DUTY"}:
        return "ON_DUTY"
    if val in {"L", "LATE"}:
        return "LATE"
    return "PRESENT"


@router.post("/biometric-import", status_code=status.HTTP_201_CREATED)
async def import_biometric_attendance_csv(
    body: BiometricCsvImportIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> dict:
    """Import biometric/RFID CSV logs (roll_no,status) into a class attendance session."""
    await require_course_access(session, body.course_id, user, tenant_id)
    students = (
        await session.execute(scoped(select(Student), Student, tenant_id))
    ).scalars().all()
    student_by_roll = {s.roll_no.strip().upper(): s for s in students if s.roll_no}

    reader = csv.reader(io.StringIO(body.csv_text.strip()))
    parsed_records: list[dict[str, Any]] = []
    unmatched_roll_nos: list[str] = []
    seen_students: set[int] = set()

    for idx, row in enumerate(reader):
        if not row or all(not cell.strip() for cell in row):
            continue
        first = row[0].strip()
        if idx == 0 and first.lower() in {"roll_no", "roll", "reg_no", "student_roll", "usn"}:
            continue
        status_raw = row[1].strip() if len(row) > 1 else "PRESENT"
        remarks = row[2].strip() if len(row) > 2 and row[2].strip() else "Biometric sync"
        match = student_by_roll.get(first.upper())
        if match is None:
            unmatched_roll_nos.append(first)
            continue
        if match.id in seen_students:
            continue
        seen_students.add(match.id)
        parsed_records.append(
            {
                "student_id": match.id,
                "status": _normalize_biometric_status(status_raw),
                "remarks": remarks,
            }
        )

    if not parsed_records:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "No matching student roll numbers found in biometric CSV payload.",
        )

    att_session = await record_attendance_session(
        session=session,
        tenant_id=tenant_id,
        faculty_id=user.id,
        course_id=body.course_id,
        session_date=body.date,
        slot=body.slot,
        term=body.term,
        topic=body.topic,
        records=parsed_records,
    )
    await record_audit_log(
        session,
        action="BIOMETRIC_ATTENDANCE_IMPORT",
        entity_type="attendance_session",
        entity_id=att_session.id,
        actor_user=user,
        college_id=tenant_id,
        severity="INFO",
        details=f"imported={len(parsed_records)}, unmatched={len(unmatched_roll_nos)}",
        commit=True,
    )
    return {
        "session_id": att_session.id,
        "course_id": att_session.course_id,
        "date": str(att_session.date),
        "slot": att_session.slot,
        "imported_count": len(parsed_records),
        "unmatched_roll_nos": unmatched_roll_nos,
    }
