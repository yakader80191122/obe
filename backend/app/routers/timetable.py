"""Course Registration & Automated Timetable Engine Router (Multi-Tenant SaaS).

Works dynamically for K-12 Schools (Fixed Class + Period Bell Schedule) and
Colleges/Universities (CBCS Electives + Credit Limits + Multi-Section Labs).
"""
from __future__ import annotations

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.db import get_session
from app.models import Course, Department, Enrollment, Regulation, Student, User
from app.models.hr import EmployeeProfile
from app.models.timetable import (
    AcademicSection,
    CampusRoom,
    CourseOfferingQuota,
    CourseRegistrationRequest,
    RegistrationWindow,
    TimetableEntry,
    TimetablePeriodTemplate,
)
from app.services.timetable import (
    auto_generate_section_timetable,
    detect_timetable_conflicts,
    seed_default_bell_schedule,
    submit_student_registration,
    sync_enrollment,
)
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped, user_has_permission

router = APIRouter(tags=["timetable-and-registrations"])

VALID_DAYS = {"MON", "TUE", "WED", "THU", "FRI", "SAT"}


# ==========================================
# Pydantic Schemas
# ==========================================
class RoomIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=50)
    name: str = Field(..., min_length=1, max_length=150)
    building: str | None = None
    capacity: int = Field(60, ge=1, le=2000)
    room_type: str = Field("LECTURE")


class PeriodTemplateIn(BaseModel):
    period_number: int = Field(..., ge=1, le=15)
    label: str = Field(..., min_length=1, max_length=80)
    start_time: str = Field(..., min_length=3, max_length=15)
    end_time: str = Field(..., min_length=3, max_length=15)
    is_break: bool = False


class SectionIn(BaseModel):
    regulation_id: int
    term: str = Field("2026-Odd", min_length=1, max_length=30)
    semester: int = Field(1, ge=1, le=12)
    code: str = Field(..., min_length=1, max_length=50)
    name: str = Field(..., min_length=1, max_length=150)
    homeroom_id: int | None = None
    coordinator_user_id: int | None = None


class TimetableEntryIn(BaseModel):
    term: str = Field("2026-Odd", min_length=1, max_length=30)
    section_id: int
    course_id: int
    faculty_id: int | None = None
    room_id: int | None = None
    day_of_week: str = Field(..., description="MON, TUE, WED, THU, FRI, SAT")
    period_number: int = Field(..., ge=1, le=15)
    slot_type: str = Field("LECTURE")


class AutoGenerateCourseSpec(BaseModel):
    course_id: int
    faculty_id: int | None = None
    room_id: int | None = None
    hours_per_week: int = Field(3, ge=1, le=12)
    slot_type: str = "LECTURE"


class AutoGenerateTimetableIn(BaseModel):
    section_id: int
    term: str = Field("2026-Odd", min_length=1, max_length=30)
    working_days: list[str] = Field(default_factory=lambda: ["MON", "TUE", "WED", "THU", "FRI"])
    course_specs: list[AutoGenerateCourseSpec]
    clear_existing: bool = True


class RegistrationWindowIn(BaseModel):
    regulation_id: int
    term: str = Field("2026-Odd", min_length=1, max_length=30)
    title: str = Field(..., min_length=2, max_length=150)
    mode: str = Field("CBCS_ELECTIVE")
    min_credits: int = Field(12, ge=0, le=60)
    max_credits: int = Field(28, ge=1, le=80)
    is_open: bool = True


class CourseQuotaIn(BaseModel):
    course_id: int
    term: str = Field("2026-Odd", min_length=1, max_length=30)
    max_seats: int = Field(60, ge=1, le=2000)
    is_elective: bool = False
    prerequisite_course_id: int | None = None


class RegisterCourseIn(BaseModel):
    student_id: int
    course_id: int
    term: str = Field("2026-Odd", min_length=1, max_length=30)
    remarks: str | None = None


class UpdateRegistrationStatusIn(BaseModel):
    status: str = Field(..., description="APPROVED | PENDING | WAITLISTED | DROPPED")
    remarks: str | None = None


class BulkFixedAssignIn(BaseModel):
    student_ids: list[int]
    course_ids: list[int]
    term: str = Field("2026-Odd", min_length=1, max_length=30)


# ==========================================
# 1. CAMPUS ROOMS
# ==========================================
@router.get("/timetable/rooms")
async def list_rooms(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.view", "timetable.manage")),
):
    rows = (
        await session.execute(scoped(select(CampusRoom), CampusRoom, tenant_id).order_by(CampusRoom.code))
    ).scalars().all()
    return [
        {
            "id": r.id,
            "code": r.code,
            "name": r.name,
            "building": r.building,
            "capacity": r.capacity,
            "room_type": r.room_type,
        }
        for r in rows
    ]


@router.post("/timetable/rooms", status_code=status.HTTP_201_CREATED)
async def create_room(
    body: RoomIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    code = body.code.strip().upper()
    dup = (
        await session.execute(scoped(select(CampusRoom), CampusRoom, tenant_id).where(CampusRoom.code == code))
    ).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Room '{code}' already exists")

    room = CampusRoom(
        tenant_id=tenant_id,
        code=code,
        name=body.name.strip(),
        building=body.building,
        capacity=body.capacity,
        room_type=body.room_type.upper(),
    )
    session.add(room)
    await session.commit()
    await session.refresh(room)
    return {
        "id": room.id,
        "code": room.code,
        "name": room.name,
        "building": room.building,
        "capacity": room.capacity,
        "room_type": room.room_type,
    }


@router.delete("/timetable/rooms/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_room(
    room_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    room = await require_owned(session, CampusRoom, room_id, tenant_id)
    await session.delete(room)
    await session.commit()


# ==========================================
# 2. BELL SCHEDULE PERIOD TEMPLATES
# ==========================================
@router.get("/timetable/periods")
async def list_periods(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.view", "timetable.manage")),
):
    rows = (
        await session.execute(
            scoped(select(TimetablePeriodTemplate), TimetablePeriodTemplate, tenant_id)
            .order_by(TimetablePeriodTemplate.period_number)
        )
    ).scalars().all()
    return [
        {
            "id": p.id,
            "period_number": p.period_number,
            "label": p.label,
            "start_time": p.start_time,
            "end_time": p.end_time,
            "is_break": p.is_break,
        }
        for p in rows
    ]


@router.post("/timetable/periods", status_code=status.HTTP_201_CREATED)
async def upsert_period(
    body: PeriodTemplateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    existing = (
        await session.execute(
            scoped(select(TimetablePeriodTemplate), TimetablePeriodTemplate, tenant_id).where(
                TimetablePeriodTemplate.period_number == body.period_number
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        existing = TimetablePeriodTemplate(
            tenant_id=tenant_id,
            period_number=body.period_number,
            label=body.label.strip(),
            start_time=body.start_time.strip(),
            end_time=body.end_time.strip(),
            is_break=body.is_break,
        )
        session.add(existing)
    else:
        existing.label = body.label.strip()
        existing.start_time = body.start_time.strip()
        existing.end_time = body.end_time.strip()
        existing.is_break = body.is_break

    await session.commit()
    await session.refresh(existing)
    return {
        "id": existing.id,
        "period_number": existing.period_number,
        "label": existing.label,
        "start_time": existing.start_time,
        "end_time": existing.end_time,
        "is_break": existing.is_break,
    }


@router.post("/timetable/periods/seed-defaults")
async def seed_periods_endpoint(
    institution_type: str | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    rows = await seed_default_bell_schedule(session, tenant_id, institution_type)
    return [
        {
            "id": p.id,
            "period_number": p.period_number,
            "label": p.label,
            "start_time": p.start_time,
            "end_time": p.end_time,
            "is_break": p.is_break,
        }
        for p in rows
    ]


@router.delete("/timetable/periods/{period_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_period(
    period_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    row = await require_owned(session, TimetablePeriodTemplate, period_id, tenant_id)
    await session.delete(row)
    await session.commit()


# ==========================================
# 3. ACADEMIC SECTIONS
# ==========================================
@router.get("/timetable/sections")
async def list_sections(
    term: str | None = Query(default=None),
    regulation_id: int | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.view", "timetable.manage")),
):
    stmt = scoped(select(AcademicSection), AcademicSection, tenant_id)
    if term:
        stmt = stmt.where(AcademicSection.term == term)
    if regulation_id:
        stmt = stmt.where(AcademicSection.regulation_id == regulation_id)
    rows = (await session.execute(stmt.order_by(AcademicSection.code))).scalars().all()

    regs = {r.id: r for r in (await session.execute(scoped(select(Regulation), Regulation, tenant_id))).scalars().all()}
    rooms = {r.id: r for r in (await session.execute(scoped(select(CampusRoom), CampusRoom, tenant_id))).scalars().all()}

    return [
        {
            "id": s.id,
            "regulation_id": s.regulation_id,
            "regulation_code": regs[s.regulation_id].code if s.regulation_id in regs else None,
            "term": s.term,
            "semester": s.semester,
            "code": s.code,
            "name": s.name,
            "homeroom_id": s.homeroom_id,
            "homeroom_code": rooms[s.homeroom_id].code if s.homeroom_id in rooms else None,
            "coordinator_user_id": s.coordinator_user_id,
        }
        for s in rows
    ]


@router.post("/timetable/sections", status_code=status.HTTP_201_CREATED)
async def create_section(
    body: SectionIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    await require_owned(session, Regulation, body.regulation_id, tenant_id)
    if body.homeroom_id is not None:
        await require_owned(session, CampusRoom, body.homeroom_id, tenant_id)

    clean_code = body.code.strip().upper()
    dup = (
        await session.execute(
            scoped(select(AcademicSection), AcademicSection, tenant_id).where(
                AcademicSection.regulation_id == body.regulation_id,
                AcademicSection.term == body.term,
                AcademicSection.code == clean_code,
            )
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Section '{clean_code}' already exists for {body.term}")

    sec = AcademicSection(
        tenant_id=tenant_id,
        regulation_id=body.regulation_id,
        term=body.term,
        semester=body.semester,
        code=clean_code,
        name=body.name.strip(),
        homeroom_id=body.homeroom_id,
        coordinator_user_id=body.coordinator_user_id,
    )
    session.add(sec)
    await session.commit()
    await session.refresh(sec)
    return {
        "id": sec.id,
        "regulation_id": sec.regulation_id,
        "term": sec.term,
        "semester": sec.semester,
        "code": sec.code,
        "name": sec.name,
        "homeroom_id": sec.homeroom_id,
        "coordinator_user_id": sec.coordinator_user_id,
    }


@router.delete("/timetable/sections/{section_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_section(
    section_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    sec = await require_owned(session, AcademicSection, section_id, tenant_id)
    await session.delete(sec)
    await session.commit()


# ==========================================
# 4. TIMETABLE SCHEDULE & AUTOMATION
# ==========================================
async def _enrich_entries(session: AsyncSession, tenant_id: int, entries: list[TimetableEntry]) -> list[dict[str, Any]]:
    courses = {c.id: c for c in (await session.execute(scoped(select(Course), Course, tenant_id))).scalars().all()}
    sections = {s.id: s for s in (await session.execute(scoped(select(AcademicSection), AcademicSection, tenant_id))).scalars().all()}
    rooms = {r.id: r for r in (await session.execute(scoped(select(CampusRoom), CampusRoom, tenant_id))).scalars().all()}
    periods = {
        p.period_number: p
        for p in (await session.execute(scoped(select(TimetablePeriodTemplate), TimetablePeriodTemplate, tenant_id))).scalars().all()
    }
    users = {
        u.id: u
        for u in (await session.execute(select(User).where(User.college_id == tenant_id))).scalars().all()
    }
    departments = {
        d.id: d
        for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()
    }
    emps = {
        emp.user_id: emp
        for emp in (
            await session.execute(
                scoped(select(EmployeeProfile), EmployeeProfile, tenant_id).where(
                    EmployeeProfile.user_id.is_not(None)
                )
            )
        ).scalars().all()
        if emp.user_id is not None
    }

    result = []
    for e in entries:
        u = users.get(e.faculty_id) if e.faculty_id else None
        emp = emps.get(e.faculty_id) if e.faculty_id else None
        dept_id = (
            u.department_id
            if (u and u.department_id is not None)
            else (emp.department_id if emp else None)
        )
        dept = departments.get(dept_id) if dept_id else None
        fac_name = (
            (u.full_name if (u and u.full_name) else None)
            or (emp.full_name if (emp and emp.full_name) else None)
            or (u.email.split("@")[0].replace(".", " ").title() if u else None)
        )
        fac_designation = (u.designation if (u and u.designation) else None) or (emp.designation if emp else None)
        fac_phone = (u.phone if (u and u.phone) else None) or (emp.phone if emp else None)
        dept_name = dept.name if dept else None
        dept_code = dept.code if dept else None
        room = rooms.get(e.room_id) if e.room_id else None

        result.append({
            "id": e.id,
            "term": e.term,
            "section_id": e.section_id,
            "section_code": sections[e.section_id].code if e.section_id in sections else None,
            "section_name": sections[e.section_id].name if e.section_id in sections else None,
            "course_id": e.course_id,
            "course_code": courses[e.course_id].code if e.course_id in courses else None,
            "course_title": courses[e.course_id].title if e.course_id in courses else None,
            "faculty_id": e.faculty_id,
            "faculty_name": fac_name,
            "faculty_email": u.email if u else None,
            "faculty_designation": fac_designation,
            "faculty_phone": fac_phone,
            "department_name": dept_name,
            "department_code": dept_code,
            "room_id": e.room_id,
            "room_code": room.code if room else None,
            "room_name": room.name if room else None,
            "day_of_week": e.day_of_week,
            "period_number": e.period_number,
            "period_label": periods[e.period_number].label if e.period_number in periods else f"Period {e.period_number}",
            "start_time": periods[e.period_number].start_time if e.period_number in periods else None,
            "end_time": periods[e.period_number].end_time if e.period_number in periods else None,
            "slot_type": e.slot_type,
        })
    return result


@router.get("/timetable/entries")
async def list_timetable_entries(
    term: str = Query("2026-Odd"),
    section_id: int | None = Query(default=None),
    faculty_id: int | None = Query(default=None),
    room_id: int | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.view", "timetable.manage")),
):
    stmt = scoped(select(TimetableEntry), TimetableEntry, tenant_id).where(TimetableEntry.term == term)
    if section_id:
        stmt = stmt.where(TimetableEntry.section_id == section_id)
    if faculty_id:
        stmt = stmt.where(TimetableEntry.faculty_id == faculty_id)
    if room_id:
        stmt = stmt.where(TimetableEntry.room_id == room_id)

    entries = list((await session.execute(stmt.order_by(TimetableEntry.day_of_week, TimetableEntry.period_number))).scalars().all())
    return await _enrich_entries(session, tenant_id, entries)


@router.get("/timetable/my-schedule")
async def get_my_schedule(
    term: str = Query("2026-Odd"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("timetable.view", "timetable.manage")),
):
    """Personalized schedule for logged-in Teacher/Faculty OR Student/Parent portal."""
    linked_stu_id = getattr(user, "_linked_student_id", None)
    if linked_stu_id:
        enrolled_cids = list(
            (
                await session.execute(
                    scoped(select(Enrollment.course_id), Enrollment, tenant_id).where(
                        Enrollment.student_id == linked_stu_id,
                        Enrollment.term == term,
                    )
                )
            ).scalars().all()
        )
        if not enrolled_cids:
            return []
        entries = list(
            (
                await session.execute(
                    scoped(select(TimetableEntry), TimetableEntry, tenant_id)
                    .where(TimetableEntry.term == term, TimetableEntry.course_id.in_(enrolled_cids))
                    .order_by(TimetableEntry.period_number)
                )
            ).scalars().all()
        )
    else:
        entries = list(
            (
                await session.execute(
                    scoped(select(TimetableEntry), TimetableEntry, tenant_id)
                    .where(TimetableEntry.term == term, TimetableEntry.faculty_id == user.id)
                    .order_by(TimetableEntry.period_number)
                )
            ).scalars().all()
        )
    return await _enrich_entries(session, tenant_id, entries)


@router.post("/timetable/entries", status_code=status.HTTP_201_CREATED)
async def create_timetable_entry(
    body: TimetableEntryIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    day = body.day_of_week.strip().upper()
    if day not in VALID_DAYS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Invalid day_of_week '{day}'.")

    await require_owned(session, AcademicSection, body.section_id, tenant_id)
    await require_owned(session, Course, body.course_id, tenant_id)
    if body.room_id is not None:
        await require_owned(session, CampusRoom, body.room_id, tenant_id)
    if body.faculty_id is not None:
        fac = (await session.execute(select(User).where(User.id == body.faculty_id, User.college_id == tenant_id))).scalar_one_or_none()
        if fac is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Assigned faculty/teacher not found in this institution")

    conflicts = await detect_timetable_conflicts(
        session=session,
        tenant_id=tenant_id,
        term=body.term,
        day_of_week=day,
        period_number=body.period_number,
        section_id=body.section_id,
        faculty_id=body.faculty_id,
        room_id=body.room_id,
    )
    if conflicts:
        raise HTTPException(status.HTTP_409_CONFLICT, "; ".join(conflicts))

    entry = TimetableEntry(
        tenant_id=tenant_id,
        term=body.term,
        section_id=body.section_id,
        course_id=body.course_id,
        faculty_id=body.faculty_id,
        room_id=body.room_id,
        day_of_week=day,
        period_number=body.period_number,
        slot_type=body.slot_type.upper(),
    )
    session.add(entry)
    await session.commit()
    await session.refresh(entry)
    enriched = await _enrich_entries(session, tenant_id, [entry])
    return enriched[0]


@router.post("/timetable/auto-generate")
async def run_auto_timetable_generator(
    body: AutoGenerateTimetableIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    clean_days = [d.strip().upper() for d in body.working_days if d.strip().upper() in VALID_DAYS]
    if not clean_days:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Provide at least one valid working day (MON-SAT).")

    result = await auto_generate_section_timetable(
        session=session,
        tenant_id=tenant_id,
        section_id=body.section_id,
        term=body.term,
        working_days=clean_days,
        course_specs=[s.model_dump() for s in body.course_specs],
        clear_existing=body.clear_existing,
    )
    return result


@router.delete("/timetable/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_timetable_entry(
    entry_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    entry = await require_owned(session, TimetableEntry, entry_id, tenant_id)
    await session.delete(entry)
    await session.commit()


# ==========================================
# 5. COURSE REGISTRATION WINDOWS, QUOTAS & REQUESTS
# ==========================================
@router.get("/registrations/windows")
async def list_registration_windows(
    term: str | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.view", "timetable.manage")),
):
    stmt = scoped(select(RegistrationWindow), RegistrationWindow, tenant_id)
    if term:
        stmt = stmt.where(RegistrationWindow.term == term)
    rows = (await session.execute(stmt.order_by(RegistrationWindow.id.desc()))).scalars().all()
    regs = {r.id: r for r in (await session.execute(scoped(select(Regulation), Regulation, tenant_id))).scalars().all()}
    return [
        {
            "id": w.id,
            "regulation_id": w.regulation_id,
            "regulation_code": regs[w.regulation_id].code if w.regulation_id in regs else None,
            "term": w.term,
            "title": w.title,
            "mode": w.mode,
            "min_credits": w.min_credits,
            "max_credits": w.max_credits,
            "is_open": w.is_open,
        }
        for w in rows
    ]


@router.post("/registrations/windows", status_code=status.HTTP_201_CREATED)
async def upsert_registration_window(
    body: RegistrationWindowIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    await require_owned(session, Regulation, body.regulation_id, tenant_id)
    existing = (
        await session.execute(
            scoped(select(RegistrationWindow), RegistrationWindow, tenant_id).where(
                RegistrationWindow.regulation_id == body.regulation_id,
                RegistrationWindow.term == body.term,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        existing = RegistrationWindow(
            tenant_id=tenant_id,
            regulation_id=body.regulation_id,
            term=body.term,
            title=body.title.strip(),
            mode=body.mode.upper(),
            min_credits=body.min_credits,
            max_credits=body.max_credits,
            is_open=body.is_open,
        )
        session.add(existing)
    else:
        existing.title = body.title.strip()
        existing.mode = body.mode.upper()
        existing.min_credits = body.min_credits
        existing.max_credits = body.max_credits
        existing.is_open = body.is_open

    await session.commit()
    await session.refresh(existing)
    return {
        "id": existing.id,
        "regulation_id": existing.regulation_id,
        "term": existing.term,
        "title": existing.title,
        "mode": existing.mode,
        "min_credits": existing.min_credits,
        "max_credits": existing.max_credits,
        "is_open": existing.is_open,
    }


@router.get("/registrations/quotas")
async def list_course_quotas(
    term: str = Query("2026-Odd"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.view", "timetable.manage")),
):
    quotas = (
        await session.execute(
            scoped(select(CourseOfferingQuota), CourseOfferingQuota, tenant_id).where(
                CourseOfferingQuota.term == term
            )
        )
    ).scalars().all()
    courses = {c.id: c for c in (await session.execute(scoped(select(Course), Course, tenant_id))).scalars().all()}
    enroll_counts_res = await session.execute(
        scoped(select(Enrollment.course_id, func.count(Enrollment.id)), Enrollment, tenant_id)
        .where(Enrollment.term == term)
        .group_by(Enrollment.course_id)
    )
    enroll_map = {r[0]: r[1] for r in enroll_counts_res.all()}

    return [
        {
            "id": q.id,
            "course_id": q.course_id,
            "course_code": courses[q.course_id].code if q.course_id in courses else None,
            "course_title": courses[q.course_id].title if q.course_id in courses else None,
            "credits": courses[q.course_id].credits if q.course_id in courses else 0,
            "term": q.term,
            "max_seats": q.max_seats,
            "enrolled_count": enroll_map.get(q.course_id, 0),
            "is_elective": q.is_elective,
            "prerequisite_course_id": q.prerequisite_course_id,
            "prerequisite_code": courses[q.prerequisite_course_id].code if q.prerequisite_course_id in courses else None,
        }
        for q in quotas
    ]


@router.post("/registrations/quotas", status_code=status.HTTP_201_CREATED)
async def upsert_course_quota(
    body: CourseQuotaIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    await require_owned(session, Course, body.course_id, tenant_id)
    if body.prerequisite_course_id is not None:
        await require_owned(session, Course, body.prerequisite_course_id, tenant_id)

    existing = (
        await session.execute(
            scoped(select(CourseOfferingQuota), CourseOfferingQuota, tenant_id).where(
                CourseOfferingQuota.course_id == body.course_id,
                CourseOfferingQuota.term == body.term,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        existing = CourseOfferingQuota(
            tenant_id=tenant_id,
            course_id=body.course_id,
            term=body.term,
            max_seats=body.max_seats,
            is_elective=body.is_elective,
            prerequisite_course_id=body.prerequisite_course_id,
        )
        session.add(existing)
    else:
        existing.max_seats = body.max_seats
        existing.is_elective = body.is_elective
        existing.prerequisite_course_id = body.prerequisite_course_id

    await session.commit()
    await session.refresh(existing)
    return {
        "id": existing.id,
        "course_id": existing.course_id,
        "term": existing.term,
        "max_seats": existing.max_seats,
        "is_elective": existing.is_elective,
        "prerequisite_course_id": existing.prerequisite_course_id,
    }


@router.get("/registrations/requests")
async def list_registration_requests(
    term: str = Query("2026-Odd"),
    student_id: int | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("timetable.view", "timetable.manage", "timetable.register_self")),
):
    stmt = scoped(select(CourseRegistrationRequest), CourseRegistrationRequest, tenant_id).where(
        CourseRegistrationRequest.term == term
    )
    linked_stu_id = getattr(user, "_linked_student_id", None)
    if linked_stu_id and not user_has_permission(user, "timetable.manage"):
        stmt = stmt.where(CourseRegistrationRequest.student_id == linked_stu_id)
    elif student_id is not None:
        stmt = stmt.where(CourseRegistrationRequest.student_id == student_id)

    reqs = (await session.execute(stmt.order_by(CourseRegistrationRequest.id.desc()))).scalars().all()
    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    courses = {c.id: c for c in (await session.execute(scoped(select(Course), Course, tenant_id))).scalars().all()}

    return [
        {
            "id": r.id,
            "student_id": r.student_id,
            "roll_no": students[r.student_id].roll_no if r.student_id in students else None,
            "student_name": students[r.student_id].name if r.student_id in students else None,
            "course_id": r.course_id,
            "course_code": courses[r.course_id].code if r.course_id in courses else None,
            "course_title": courses[r.course_id].title if r.course_id in courses else None,
            "credits": courses[r.course_id].credits if r.course_id in courses else 0,
            "term": r.term,
            "status": r.status,
            "remarks": r.remarks,
        }
        for r in reqs
    ]


@router.post("/registrations/register", status_code=status.HTTP_201_CREATED)
async def register_student_course(
    body: RegisterCourseIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("timetable.manage", "timetable.register_self")),
):
    """Register student in a course/elective respecting Window, Seat Cap, Prerequisites & Credit Limits."""
    if not user_has_permission(user, "timetable.manage"):
        linked_stu_id = getattr(user, "_linked_student_id", None)
        if linked_stu_id != body.student_id:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                "Students can only register electives for their own student account.",
            )

    req = await submit_student_registration(
        session=session,
        tenant_id=tenant_id,
        student_id=body.student_id,
        course_id=body.course_id,
        term=body.term,
        status_override="APPROVED",
        remarks=body.remarks,
    )
    return {
        "id": req.id,
        "student_id": req.student_id,
        "course_id": req.course_id,
        "term": req.term,
        "status": req.status,
        "remarks": req.remarks,
    }


@router.patch("/registrations/requests/{req_id}")
async def update_registration_request_status(
    req_id: int,
    body: UpdateRegistrationStatusIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    next_status = body.status.strip().upper()
    if next_status not in {"APPROVED", "PENDING", "WAITLISTED", "DROPPED"}:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid registration status")

    req = await require_owned(session, CourseRegistrationRequest, req_id, tenant_id)
    req.status = next_status
    if body.remarks is not None:
        req.remarks = body.remarks

    await sync_enrollment(
        session, tenant_id, req.student_id, req.course_id, req.term, active=(next_status == "APPROVED")
    )
    await session.commit()
    await session.refresh(req)
    return {"id": req.id, "status": req.status, "remarks": req.remarks}


@router.post("/registrations/bulk-fixed-assign", status_code=status.HTTP_201_CREATED)
async def bulk_fixed_class_registration(
    body: BulkFixedAssignIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("timetable.manage")),
):
    """School Fixed-Class / Core Semester 1-Click Subject Allocation across multiple students & courses."""
    students_map = {}
    for sid in body.student_ids:
        students_map[sid] = await require_owned(session, Student, sid, tenant_id)

    courses_map = {}
    for cid in body.course_ids:
        courses_map[cid] = await require_owned(session, Course, cid, tenant_id)

    created_count = 0
    for sid, stu in students_map.items():
        for cid, crs in courses_map.items():
            if stu.regulation_id != crs.regulation_id:
                continue
            dup = (
                await session.execute(
                    scoped(select(CourseRegistrationRequest), CourseRegistrationRequest, tenant_id).where(
                        CourseRegistrationRequest.student_id == sid,
                        CourseRegistrationRequest.course_id == cid,
                        CourseRegistrationRequest.term == body.term,
                    )
                )
            ).scalar_one_or_none()
            if dup is None:
                session.add(
                    CourseRegistrationRequest(
                        tenant_id=tenant_id,
                        student_id=sid,
                        course_id=cid,
                        term=body.term,
                        status="APPROVED",
                        remarks="Fixed Class / Core Bulk Assignment",
                    )
                )
                created_count += 1
            elif dup.status != "APPROVED":
                dup.status = "APPROVED"
            await sync_enrollment(session, tenant_id, sid, cid, body.term, active=True)

    await session.commit()
    return {"status": "success", "assigned_pairs": created_count, "term": body.term}

