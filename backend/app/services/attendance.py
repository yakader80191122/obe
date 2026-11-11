"""Attendance Management & Statutory Alerts Calculation Service.

Multi-Tenant Pure & ORM Logic:
- Dynamically calculates student attendance percentages per course.
- Evaluates statutory eligibility bands:
  * ELIGIBLE (>= threshold_pct, default 75.0%)
  * CONDONATION_RISK (65.0% - 74.99% - medical exemption required)
  * DETAINED (< 65.0% - lack of attendance)
- Atomic bulk session recording with duplicate resolution.
- Institutional defaulters / low-attendance alert generator.
"""
from __future__ import annotations

from datetime import date
from typing import Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Course, Department, Enrollment, Program, Regulation, Student
from app.models.attendance import AttendanceConfig, AttendanceRecord, AttendanceSession
from app.tenancy import require_owned, scoped


async def get_or_create_attendance_config(session: AsyncSession, tenant_id: int) -> AttendanceConfig:
    """Fetch college-specific attendance rules, or bootstrap defaults."""
    cfg = (await session.execute(
        scoped(select(AttendanceConfig), AttendanceConfig, tenant_id)
    )).scalar_one_or_none()

    if cfg is None:
        cfg = AttendanceConfig(tenant_id=tenant_id, threshold_pct=75.0, condonation_min_pct=65.0)
        session.add(cfg)
        await session.flush()
        await session.commit()
        await session.refresh(cfg)
    return cfg


async def update_attendance_config(
    session: AsyncSession, tenant_id: int, threshold_pct: float, condonation_min_pct: float
) -> AttendanceConfig:
    """Update college-specific attendance threshold percentages."""
    cfg = await get_or_create_attendance_config(session, tenant_id)
    cfg.threshold_pct = threshold_pct
    cfg.condonation_min_pct = condonation_min_pct
    await session.commit()
    await session.refresh(cfg)
    return cfg


async def record_attendance_session(
    session: AsyncSession,
    tenant_id: int,
    faculty_id: int,
    course_id: int,
    session_date: date,
    slot: str,
    term: str = "2026-Odd",
    topic: str | None = None,
    records: list[dict[str, Any]] | None = None,
) -> AttendanceSession:
    """Record or update a class lecture attendance session and its student records."""
    await require_owned(session, Course, course_id, tenant_id)

    # Check for existing session on course + date + slot
    existing_session = (await session.execute(
        scoped(select(AttendanceSession), AttendanceSession, tenant_id).where(
            AttendanceSession.course_id == course_id,
            AttendanceSession.date == session_date,
            AttendanceSession.slot == slot,
        )
    )).scalar_one_or_none()

    if existing_session:
        session_obj = existing_session
        session_obj.faculty_id = faculty_id
        session_obj.term = term
        session_obj.topic = topic
    else:
        session_obj = AttendanceSession(
            tenant_id=tenant_id,
            course_id=course_id,
            faculty_id=faculty_id,
            date=session_date,
            slot=slot,
            term=term,
            topic=topic,
        )
        session.add(session_obj)
        await session.flush()

    # Re-populate attendance records
    if records is not None:
        # Delete existing records for this session
        existing_records = (await session.execute(
            scoped(select(AttendanceRecord), AttendanceRecord, tenant_id).where(
                AttendanceRecord.session_id == session_obj.id
            )
        )).scalars().all()
        for r in existing_records:
            await session.delete(r)

        await session.flush()

        for rec in records:
            new_rec = AttendanceRecord(
                tenant_id=tenant_id,
                session_id=session_obj.id,
                student_id=rec["student_id"],
                status=rec.get("status", "PRESENT").upper(),
                remarks=rec.get("remarks"),
            )
            session.add(new_rec)

    await session.commit()
    await session.refresh(session_obj)
    return session_obj


async def get_course_attendance_roster(
    session: AsyncSession,
    tenant_id: int,
    course_id: int,
    term: str | None = None,
) -> dict[str, Any]:
    """Calculate cumulative attendance percentage and eligibility status for every enrolled student."""
    course = await require_owned(session, Course, course_id, tenant_id)
    cfg = await get_or_create_attendance_config(session, tenant_id)

    # 1. Fetch all sessions for this course
    sess_stmt = scoped(select(AttendanceSession), AttendanceSession, tenant_id).where(
        AttendanceSession.course_id == course_id
    )
    if term:
        sess_stmt = sess_stmt.where(AttendanceSession.term == term)
    sessions = (await session.execute(sess_stmt.order_by(AttendanceSession.date.desc()))).scalars().all()
    session_ids = [s.id for s in sessions]
    total_sessions_count = len(session_ids)

    # 2. Fetch enrolled students
    enr_stmt = (
        scoped(select(Enrollment), Enrollment, tenant_id)
        .where(Enrollment.course_id == course_id)
    )
    if term:
        enr_stmt = enr_stmt.where(Enrollment.term == term)
    enrollments = (await session.execute(enr_stmt)).scalars().all()
    enrolled_student_ids = {e.student_id for e in enrollments}

    # Fetch all students in regulation if no enrollments yet (fall-back to cohort roster)
    if not enrolled_student_ids:
        all_students = (await session.execute(
            scoped(select(Student), Student, tenant_id).where(
                Student.regulation_id == course.regulation_id
            ).order_by(Student.roll_no)
        )).scalars().all()
    else:
        all_students = (await session.execute(
            scoped(select(Student), Student, tenant_id).where(
                Student.id.in_(enrolled_student_ids)
            ).order_by(Student.roll_no)
        )).scalars().all()

    # 3. Fetch records
    records: list[AttendanceRecord] = []
    if session_ids:
        rec_stmt = scoped(select(AttendanceRecord), AttendanceRecord, tenant_id).where(
            AttendanceRecord.session_id.in_(session_ids)
        )
        records = (await session.execute(rec_stmt)).scalars().all()

    # Group records by student
    student_records_map: dict[int, list[AttendanceRecord]] = {}
    for r in records:
        student_records_map.setdefault(r.student_id, []).append(r)

    # 4. Compute metrics per student
    students_output = []
    for st in all_students:
        st_recs = student_records_map.get(st.id, [])
        present_count = sum(1 for r in st_recs if r.status in ("PRESENT", "ON_DUTY"))
        absent_count = sum(1 for r in st_recs if r.status == "ABSENT")
        on_duty_count = sum(1 for r in st_recs if r.status == "ON_DUTY")
        late_count = sum(1 for r in st_recs if r.status == "LATE")

        if total_sessions_count > 0:
            pct = round((present_count / total_sessions_count) * 100.0, 2)
        else:
            pct = 100.0

        if pct >= cfg.threshold_pct:
            eligibility = "ELIGIBLE"
        elif pct >= cfg.condonation_min_pct:
            eligibility = "CONDONATION_RISK"
        else:
            eligibility = "DETAINED"

        students_output.append({
            "student_id": st.id,
            "roll_no": st.roll_no,
            "name": st.name,
            "email": st.email,
            "total_sessions": total_sessions_count,
            "present_count": present_count,
            "absent_count": absent_count,
            "on_duty_count": on_duty_count,
            "late_count": late_count,
            "attendance_pct": pct,
            "status": eligibility,
        })

    reg = await session.get(Regulation, course.regulation_id)
    prog = await session.get(Program, reg.program_id) if reg else None
    dept = await session.get(Department, prog.department_id) if prog else None

    return {
        "course_id": course.id,
        "course_code": course.code,
        "course_title": course.title,
        "semester": course.semester,
        "year_of_study": (course.semester + 1) // 2 if course.semester and course.semester > 0 else 1,
        "term": term,
        "regulation_code": reg.code if reg else None,
        "regulation_year": reg.year if reg else None,
        "program_name": prog.name if prog else None,
        "department_name": dept.name if dept else None,
        "total_sessions_conducted": total_sessions_count,
        "threshold_pct": cfg.threshold_pct,
        "condonation_min_pct": cfg.condonation_min_pct,
        "students": students_output,
    }


async def get_attendance_alerts(
    session: AsyncSession,
    tenant_id: int,
    department_id: int | None = None,
    term: str | None = None,
) -> list[dict[str, Any]]:
    """Scan across courses and return students falling below the mandatory threshold."""
    cfg = await get_or_create_attendance_config(session, tenant_id)

    # Fetch all courses for tenant
    stmt = scoped(select(Course), Course, tenant_id)
    if department_id:
        stmt = stmt.join(Regulation, Regulation.id == Course.regulation_id)\
                   .join(Program, Program.id == Regulation.program_id)\
                   .where(Program.department_id == department_id)

    courses = (await session.execute(stmt)).scalars().all()
    alerts: list[dict[str, Any]] = []

    for c in courses:
        roster = await get_course_attendance_roster(session, tenant_id, c.id, term)
        if roster["total_sessions_conducted"] == 0:
            continue

        for st in roster["students"]:
            if st["status"] in ("CONDONATION_RISK", "DETAINED"):
                alerts.append({
                    "student_id": st["student_id"],
                    "roll_no": st["roll_no"],
                    "student_name": st["name"],
                    "course_id": c.id,
                    "course_code": c.code,
                    "course_title": c.title,
                    "total_sessions": st["total_sessions"],
                    "attended_sessions": st["present_count"],
                    "attendance_pct": st["attendance_pct"],
                    "threshold_pct": cfg.threshold_pct,
                    "deficit_pct": round(cfg.threshold_pct - st["attendance_pct"], 2),
                    "status": st["status"],
                })

    return alerts
