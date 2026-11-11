"""Student Welfare, Mentoring & Grievance Redressal Service (Multi-Tenant B2B SaaS)."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Student, User
from app.models.institution import TenantInstitutionConfig
from app.models.welfare import (
    GrievanceCategory,
    GrievanceComment,
    GrievanceTicket,
    MentorAssignment,
    MentoringSession,
)
from app.tenancy import require_owned, scoped


def _utc_aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def is_sla_breached(ticket: GrievanceTicket) -> bool:
    if ticket.status in ("RESOLVED", "CLOSED"):
        return False
    due = _utc_aware(ticket.sla_due_at)
    return bool(due and datetime.now(timezone.utc) > due)


async def ensure_welfare_defaults(
    session: AsyncSession, tenant_id: int, force_missing: bool = False
) -> dict[str, int]:
    """Seed School (Anti-Bullying/Child Safety) or College (Anti-Ragging, POSH/ICC, SC/ST) cells."""
    cfg = (
        await session.execute(scoped(select(TenantInstitutionConfig), TenantInstitutionConfig, tenant_id))
    ).scalar_one_or_none()
    is_school = bool(cfg and cfg.institution_type == "SCHOOL_K12")

    existing_codes = set(
        (await session.execute(scoped(select(GrievanceCategory.code), GrievanceCategory, tenant_id))).scalars().all()
    )
    if existing_codes and not force_missing:
        return {"created_categories": 0}

    presets = (
        [
            {"code": "ANTI_BULLY", "name": "Anti-Bullying & Child Safety", "cell_name": "Child Protection & Anti-Bullying Committee", "sla_hours": 24, "is_confidential": True},
            {"code": "TRANSPORT_SAFETY", "name": "School Bus & Safety Concern", "cell_name": "Transport Safety Officer", "sla_hours": 48, "is_confidential": False},
            {"code": "ACADEMIC", "name": "Classroom / Exam Concern", "cell_name": "Principal & Academic Cell", "sla_hours": 72, "is_confidential": False},
            {"code": "GENERAL", "name": "General Welfare & Parent Feedback", "cell_name": "Student Welfare Desk", "sla_hours": 72, "is_confidential": False},
        ]
        if is_school
        else [
            {"code": "ANTI_RAGGING", "name": "Anti-Ragging Incident / Alert", "cell_name": "UGC Anti-Ragging Committee", "sla_hours": 24, "is_confidential": True},
            {"code": "POSH_ICC", "name": "Internal Complaints Committee (POSH)", "cell_name": "ICC / Women Welfare Cell", "sla_hours": 48, "is_confidential": True},
            {"code": "SC_ST", "name": "SC/ST & Equal Opportunity Cell", "cell_name": "SC/ST Welfare Committee", "sla_hours": 72, "is_confidential": True},
            {"code": "ACADEMIC_EXAM", "name": "Academic & Examination Grievance", "cell_name": "Controller / Grievance Cell", "sla_hours": 72, "is_confidential": False},
            {"code": "HOSTEL_MESS", "name": "Hostel & Campus Facilities", "cell_name": "Chief Warden Welfare Desk", "sla_hours": 48, "is_confidential": False},
            {"code": "GENERAL", "name": "General Student Grievance", "cell_name": "Student Grievance Redressal Committee (SGRC)", "sla_hours": 96, "is_confidential": False},
        ]
    )

    created = 0
    for item in presets:
        if item["code"] not in existing_codes:
            session.add(GrievanceCategory(tenant_id=tenant_id, **item))
            created += 1

    if created:
        await session.commit()
    return {"created_categories": created}


async def bulk_pair_mentees(
    session: AsyncSession,
    tenant_id: int,
    mentor_user_id: int,
    student_ids: list[int],
    academic_year: str = "2026-2027",
    notes: str | None = None,
) -> list[MentorAssignment]:
    """Pair students with a faculty/teacher mentor, reassigning prior active mentors cleanly."""
    mentor = (
        await session.execute(select(User).where(User.id == mentor_user_id, User.college_id == tenant_id))
    ).scalar_one_or_none()
    if mentor is None or not mentor.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mentor user account not found or inactive in institution")

    if not student_ids:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Select at least one student to pair")

    out: list[MentorAssignment] = []
    for stu_id in dict.fromkeys(student_ids):
        await require_owned(session, Student, stu_id, tenant_id)

        # Deactivate other active mentors for this student + academic_year
        prev_active = (
            await session.execute(
                scoped(select(MentorAssignment), MentorAssignment, tenant_id).where(
                    MentorAssignment.student_id == stu_id,
                    MentorAssignment.academic_year == academic_year,
                    MentorAssignment.is_active.is_(True),
                )
            )
        ).scalars().all()
        for prev in prev_active:
            if prev.mentor_user_id != mentor_user_id:
                prev.is_active = False

        existing_pair = (
            await session.execute(
                scoped(select(MentorAssignment), MentorAssignment, tenant_id).where(
                    MentorAssignment.mentor_user_id == mentor_user_id,
                    MentorAssignment.student_id == stu_id,
                    MentorAssignment.academic_year == academic_year,
                )
            )
        ).scalar_one_or_none()

        if existing_pair:
            existing_pair.is_active = True
            existing_pair.assigned_date = date.today()
            if notes is not None:
                existing_pair.notes = notes
            out.append(existing_pair)
        else:
            row = MentorAssignment(
                tenant_id=tenant_id,
                mentor_user_id=mentor_user_id,
                student_id=stu_id,
                academic_year=academic_year,
                assigned_date=date.today(),
                is_active=True,
                notes=notes,
            )
            session.add(row)
            await session.flush()
            out.append(row)

    await session.commit()
    return out


async def submit_grievance_ticket(
    session: AsyncSession,
    tenant_id: int,
    submitted_by_user_id: int,
    student_id: int | None,
    category_id: int | None,
    subject: str,
    description: str,
    priority: str = "MEDIUM",
    is_anonymous: bool = False,
) -> GrievanceTicket:
    sla_hours = 72
    if category_id is not None:
        cat = await require_owned(session, GrievanceCategory, category_id, tenant_id)
        sla_hours = cat.sla_hours

    existing_max = (
        await session.execute(
            scoped(select(func.max(GrievanceTicket.id)), GrievanceTicket, tenant_id)
        )
    ).scalar_one() or 0
    seq = existing_max + 1
    ticket_no = f"GRV-{date.today().year}-{seq:04d}"

    now = datetime.now(timezone.utc)
    ticket = GrievanceTicket(
        tenant_id=tenant_id,
        ticket_no=ticket_no,
        category_id=category_id,
        submitted_by_user_id=submitted_by_user_id,
        student_id=student_id,
        is_anonymous=is_anonymous,
        subject=subject.strip(),
        description=description.strip(),
        priority=priority.upper(),
        status="OPEN",
        sla_due_at=now + timedelta(hours=sla_hours),
    )
    session.add(ticket)
    await session.commit()
    await session.refresh(ticket)
    return ticket


async def get_welfare_analytics(session: AsyncSession, tenant_id: int) -> dict[str, Any]:
    active_assignments = (
        await session.execute(
            scoped(select(MentorAssignment), MentorAssignment, tenant_id).where(MentorAssignment.is_active.is_(True))
        )
    ).scalars().all()
    unique_mentors = len({a.mentor_user_id for a in active_assignments})
    paired_mentees = len({a.student_id for a in active_assignments})
    total_students = (
        await session.execute(scoped(select(func.count(Student.id)), Student, tenant_id))
    ).scalar_one()

    ratio_value = round(paired_mentees / unique_mentors, 1) if unique_mentors > 0 else 0.0
    total_sessions = (
        await session.execute(scoped(select(func.count(MentoringSession.id)), MentoringSession, tenant_id))
    ).scalar_one()

    tickets = (
        await session.execute(scoped(select(GrievanceTicket), GrievanceTicket, tenant_id))
    ).scalars().all()
    open_tickets = sum(1 for t in tickets if t.status in ("OPEN", "IN_REVIEW"))
    sla_breached = sum(1 for t in tickets if is_sla_breached(t))
    resolved_tickets = sum(1 for t in tickets if t.status in ("RESOLVED", "CLOSED"))

    return {
        "active_mentors": unique_mentors,
        "paired_mentees": paired_mentees,
        "total_students": total_students,
        "avg_mentees_per_mentor": ratio_value,
        "nba_ratio_compliant": unique_mentors > 0 and ratio_value <= 20.0,
        "total_sessions": total_sessions,
        "total_tickets": len(tickets),
        "open_tickets": open_tickets,
        "sla_breached_tickets": sla_breached,
        "resolved_tickets": resolved_tickets,
    }

