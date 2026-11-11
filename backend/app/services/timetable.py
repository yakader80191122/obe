"""Timetable Automation & Course Registration Engine Service (Multi-Tenant SaaS).

Handles:
- School vs College bell schedule presets.
- Multi-dimensional Timetable Conflict Detection (Section, Faculty, Room collisions).
- Automated Constraint-Satisfaction Timetable Scheduler with daily subject spreading.
- CBCS Elective Registration rules (Window open, Prerequisite, Seat Quota, Credit Cap)
  & School Fixed-Class Bulk Enrollment sync into Core OBE Enrollment table.
"""
from __future__ import annotations

from typing import Any
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Course, Enrollment, Student, User
from app.models.timetable import (
    AcademicSection,
    CampusRoom,
    CourseOfferingQuota,
    CourseRegistrationRequest,
    RegistrationWindow,
    TimetableEntry,
    TimetablePeriodTemplate,
)
from app.services.institution import get_or_create_institution_config
from app.tenancy import require_owned, scoped


DEFAULT_SCHOOL_PERIODS = [
    {"period_number": 1, "label": "Period 1", "start_time": "08:30", "end_time": "09:15", "is_break": False},
    {"period_number": 2, "label": "Period 2", "start_time": "09:15", "end_time": "10:00", "is_break": False},
    {"period_number": 3, "label": "Short Recess", "start_time": "10:00", "end_time": "10:15", "is_break": True},
    {"period_number": 4, "label": "Period 3", "start_time": "10:15", "end_time": "11:00", "is_break": False},
    {"period_number": 5, "label": "Period 4", "start_time": "11:00", "end_time": "11:45", "is_break": False},
    {"period_number": 6, "label": "Lunch Break", "start_time": "11:45", "end_time": "12:30", "is_break": True},
    {"period_number": 7, "label": "Period 5", "start_time": "12:30", "end_time": "13:15", "is_break": False},
    {"period_number": 8, "label": "Period 6", "start_time": "13:15", "end_time": "14:00", "is_break": False},
    {"period_number": 9, "label": "Period 7", "start_time": "14:00", "end_time": "14:45", "is_break": False},
]

DEFAULT_COLLEGE_PERIODS = [
    {"period_number": 1, "label": "Hour 1", "start_time": "09:00", "end_time": "09:50", "is_break": False},
    {"period_number": 2, "label": "Hour 2", "start_time": "09:50", "end_time": "10:40", "is_break": False},
    {"period_number": 3, "label": "Morning Break", "start_time": "10:40", "end_time": "10:55", "is_break": True},
    {"period_number": 4, "label": "Hour 3", "start_time": "10:55", "end_time": "11:45", "is_break": False},
    {"period_number": 5, "label": "Hour 4", "start_time": "11:45", "end_time": "12:35", "is_break": False},
    {"period_number": 6, "label": "Lunch Break", "start_time": "12:35", "end_time": "13:30", "is_break": True},
    {"period_number": 7, "label": "Hour 5", "start_time": "13:30", "end_time": "14:20", "is_break": False},
    {"period_number": 8, "label": "Hour 6", "start_time": "14:20", "end_time": "15:10", "is_break": False},
    {"period_number": 9, "label": "Hour 7", "start_time": "15:10", "end_time": "16:00", "is_break": False},
]


async def seed_default_bell_schedule(
    session: AsyncSession, tenant_id: int, institution_type: str | None = None
) -> list[TimetablePeriodTemplate]:
    """Populate default School or College period templates if absent."""
    if not institution_type:
        cfg = await get_or_create_institution_config(session, tenant_id)
        institution_type = cfg.institution_type

    existing = (
        await session.execute(
            scoped(select(TimetablePeriodTemplate), TimetablePeriodTemplate, tenant_id)
            .order_by(TimetablePeriodTemplate.period_number)
        )
    ).scalars().all()
    if existing:
        return list(existing)

    tpls = DEFAULT_SCHOOL_PERIODS if institution_type == "SCHOOL_K12" else DEFAULT_COLLEGE_PERIODS
    created = []
    for item in tpls:
        row = TimetablePeriodTemplate(tenant_id=tenant_id, **item)
        session.add(row)
        created.append(row)
    await session.commit()
    for row in created:
        await session.refresh(row)
    return created


async def detect_timetable_conflicts(
    session: AsyncSession,
    tenant_id: int,
    term: str,
    day_of_week: str,
    period_number: int,
    section_id: int,
    faculty_id: int | None = None,
    room_id: int | None = None,
    ignore_entry_id: int | None = None,
) -> list[str]:
    """Detect Section, Faculty, and Room scheduling clashes for a single time slot."""
    stmt = scoped(select(TimetableEntry), TimetableEntry, tenant_id).where(
        TimetableEntry.term == term,
        TimetableEntry.day_of_week == day_of_week,
        TimetableEntry.period_number == period_number,
    )
    if ignore_entry_id is not None:
        stmt = stmt.where(TimetableEntry.id != ignore_entry_id)

    slot_entries = (await session.execute(stmt)).scalars().all()
    conflicts: list[str] = []

    for e in slot_entries:
        if e.section_id == section_id:
            conflicts.append(
                f"Section collision: this section already has a scheduled session on {day_of_week} Period {period_number}."
            )
        if faculty_id is not None and e.faculty_id == faculty_id:
            conflicts.append(
                f"Faculty collision: assigned instructor #{faculty_id} is already teaching on {day_of_week} Period {period_number}."
            )
        if room_id is not None and e.room_id == room_id:
            conflicts.append(
                f"Room collision: room #{room_id} is already occupied on {day_of_week} Period {period_number}."
            )

    return conflicts


async def auto_generate_section_timetable(
    session: AsyncSession,
    tenant_id: int,
    section_id: int,
    term: str,
    working_days: list[str],
    course_specs: list[dict[str, Any]],
    clear_existing: bool = True,
) -> dict[str, Any]:
    """Automated conflict-free weekly timetable generator for an AcademicSection.

    course_specs: list of {"course_id": int, "faculty_id": int | None, "room_id": int | None, "hours_per_week": int, "slot_type": str}
    """
    section = await require_owned(session, AcademicSection, section_id, tenant_id)

    periods = await seed_default_bell_schedule(session, tenant_id)
    teaching_periods = [p for p in periods if not p.is_break]
    if not teaching_periods:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "No non-break teaching periods configured in bell schedule.",
        )

    if clear_existing:
        old_rows = (
            await session.execute(
                scoped(select(TimetableEntry), TimetableEntry, tenant_id).where(
                    TimetableEntry.section_id == section_id,
                    TimetableEntry.term == term,
                )
            )
        ).scalars().all()
        for r in old_rows:
            await session.delete(r)
        await session.flush()

    # Load all existing tenant entries for that term to track occupied section/faculty/room slots
    existing_entries = (
        await session.execute(
            scoped(select(TimetableEntry), TimetableEntry, tenant_id).where(
                TimetableEntry.term == term
            )
        )
    ).scalars().all()

    busy_section: set[tuple[str, int]] = set()
    busy_faculty: set[tuple[int, str, int]] = set()
    busy_room: set[tuple[int, str, int]] = set()

    for e in existing_entries:
        if e.section_id == section_id:
            busy_section.add((e.day_of_week, e.period_number))
        if e.faculty_id is not None:
            busy_faculty.add((e.faculty_id, e.day_of_week, e.period_number))
        if e.room_id is not None:
            busy_room.add((e.room_id, e.day_of_week, e.period_number))

    # Build round-robin slot grid iterating period-by-day to balance morning vs afternoon spread
    slot_candidates: list[tuple[str, int]] = []
    for p in teaching_periods:
        for d in working_days:
            slot_candidates.append((d, p.period_number))

    scheduled: list[TimetableEntry] = []
    unplaced: list[dict[str, Any]] = []

    # Track per-(course, day) count so we spread lectures across distinct days first
    course_day_counts: dict[tuple[int, str], int] = {}

    for spec in course_specs:
        cid = int(spec["course_id"])
        await require_owned(session, Course, cid, tenant_id)
        fid = int(spec["faculty_id"]) if spec.get("faculty_id") else None
        rid = int(spec["room_id"]) if spec.get("room_id") else section.homeroom_id
        hours_needed = max(1, min(int(spec.get("hours_per_week") or 3), len(slot_candidates)))
        slot_type = spec.get("slot_type") or "LECTURE"

        placed_for_course = 0
        # Pass 1: At most 1 hour per day for this subject (even spread)
        # Pass 2: Allow additional hours on days if hours_needed > working_days
        for max_per_day in (1, 2, 4):
            if placed_for_course >= hours_needed:
                break
            # Order days prioritizing days with fewer sessions of this course & lighter load
            for day, pnum in slot_candidates:
                if placed_for_course >= hours_needed:
                    break
                if course_day_counts.get((cid, day), 0) >= max_per_day:
                    continue
                if (day, pnum) in busy_section:
                    continue
                if fid is not None and (fid, day, pnum) in busy_faculty:
                    continue
                if rid is not None and (rid, day, pnum) in busy_room:
                    continue

                entry = TimetableEntry(
                    tenant_id=tenant_id,
                    term=term,
                    section_id=section_id,
                    course_id=cid,
                    faculty_id=fid,
                    room_id=rid,
                    day_of_week=day,
                    period_number=pnum,
                    slot_type=slot_type,
                )
                session.add(entry)
                scheduled.append(entry)
                busy_section.add((day, pnum))
                if fid is not None:
                    busy_faculty.add((fid, day, pnum))
                if rid is not None:
                    busy_room.add((rid, day, pnum))
                course_day_counts[(cid, day)] = course_day_counts.get((cid, day), 0) + 1
                placed_for_course += 1

        if placed_for_course < hours_needed:
            unplaced.append({
                "course_id": cid,
                "requested_hours": hours_needed,
                "scheduled_hours": placed_for_course,
                "reason": "Insufficient clash-free teacher/room/period slots remaining",
            })

    await session.commit()
    for s_entry in scheduled:
        await session.refresh(s_entry)

    return {
        "section_id": section_id,
        "term": term,
        "scheduled_count": len(scheduled),
        "unplaced": unplaced,
        "entries_ids": [e.id for e in scheduled],
    }


async def sync_enrollment(
    session: AsyncSession, tenant_id: int, student_id: int, course_id: int, term: str, active: bool
) -> None:
    """Ensure Core OBE Enrollment table mirrors approved CourseRegistrationRequest cleanly."""
    existing = (
        await session.execute(
            scoped(select(Enrollment), Enrollment, tenant_id).where(
                Enrollment.student_id == student_id,
                Enrollment.course_id == course_id,
                Enrollment.term == term,
            )
        )
    ).scalar_one_or_none()

    if active and existing is None:
        session.add(
            Enrollment(
                tenant_id=tenant_id,
                student_id=student_id,
                course_id=course_id,
                term=term,
            )
        )
    elif not active and existing is not None:
        await session.delete(existing)


async def submit_student_registration(
    session: AsyncSession,
    tenant_id: int,
    student_id: int,
    course_id: int,
    term: str,
    status_override: str = "APPROVED",
    remarks: str | None = None,
) -> CourseRegistrationRequest:
    """Validate registration window, prerequisites, seat quota, and credit cap before registering."""
    student = await require_owned(session, Student, student_id, tenant_id)
    course = await require_owned(session, Course, course_id, tenant_id)

    if student.regulation_id != course.regulation_id:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Course does not belong to the student's regulation/board.",
        )

    # 1. Check registration window if configured
    window = (
        await session.execute(
            scoped(select(RegistrationWindow), RegistrationWindow, tenant_id).where(
                RegistrationWindow.regulation_id == student.regulation_id,
                RegistrationWindow.term == term,
            )
        )
    ).scalar_one_or_none()
    if window is not None and not window.is_open:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Registration window '{window.title}' for {term} is currently closed.",
        )

    # 2. Check existing duplicate registration
    dup = (
        await session.execute(
            scoped(select(CourseRegistrationRequest), CourseRegistrationRequest, tenant_id).where(
                CourseRegistrationRequest.student_id == student_id,
                CourseRegistrationRequest.course_id == course_id,
                CourseRegistrationRequest.term == term,
            )
        )
    ).scalar_one_or_none()
    if dup is not None and dup.status in ("APPROVED", "PENDING"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Student is already registered for this course/term.")

    # 3. Check seat quota & prerequisite if configured
    quota = (
        await session.execute(
            scoped(select(CourseOfferingQuota), CourseOfferingQuota, tenant_id).where(
                CourseOfferingQuota.course_id == course_id,
                CourseOfferingQuota.term == term,
            )
        )
    ).scalar_one_or_none()

    if quota is not None:
        if quota.prerequisite_course_id is not None:
            prereq_met = (
                await session.execute(
                    scoped(select(Enrollment), Enrollment, tenant_id).where(
                        Enrollment.student_id == student_id,
                        Enrollment.course_id == quota.prerequisite_course_id,
                    )
                )
            ).scalars().first()
            if prereq_met is None:
                prereq_course = await session.get(Course, quota.prerequisite_course_id)
                code_lbl = prereq_course.code if prereq_course else f"#{quota.prerequisite_course_id}"
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_CONTENT,
                    f"Prerequisite course {code_lbl} has not been completed/enrolled.",
                )

        if status_override == "APPROVED":
            current_enrolled = (
                await session.execute(
                    scoped(select(func.count(Enrollment.id)), Enrollment, tenant_id).where(
                        Enrollment.course_id == course_id,
                        Enrollment.term == term,
                    )
                )
            ).scalar_one()
            if current_enrolled >= quota.max_seats:
                status_override = "WAITLISTED"
                remarks = remarks or f"Seat cap ({quota.max_seats}) reached; placed on waitlist."

    # 4. Enforce max credits limit if window exists and approving
    if window is not None and status_override == "APPROVED":
        enrolled_course_ids = list(
            (
                await session.execute(
                    scoped(select(Enrollment.course_id), Enrollment, tenant_id).where(
                        Enrollment.student_id == student_id,
                        Enrollment.term == term,
                    )
                )
            ).scalars().all()
        )
        if enrolled_course_ids:
            current_credits = (
                await session.execute(
                    select(func.coalesce(func.sum(Course.credits), 0)).where(
                        Course.id.in_(enrolled_course_ids)
                    )
                )
            ).scalar_one()
        else:
            current_credits = 0

        if (current_credits + (course.credits or 0)) > window.max_credits:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Exceeds maximum credit cap ({window.max_credits} credits) for {term}. Current: {current_credits}, Course: {course.credits}.",
            )

    if dup is None:
        req = CourseRegistrationRequest(
            tenant_id=tenant_id,
            student_id=student_id,
            course_id=course_id,
            term=term,
            status=status_override,
            remarks=remarks,
        )
        session.add(req)
    else:
        req = dup
        req.status = status_override
        req.remarks = remarks

    await sync_enrollment(
        session,
        tenant_id,
        student_id,
        course_id,
        term,
        active=(status_override == "APPROVED"),
    )
    await session.commit()
    await session.refresh(req)
    return req

