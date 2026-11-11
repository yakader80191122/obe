"""Student Support, Mentoring & Grievance Redressal Router (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools & Colleges/Universities with Strict Confidentiality & RBAC:
- Analytics & Statutory Presets: GET /welfare/analytics, POST /welfare/seed-defaults
- Mentoring & PTM Logs: GET /welfare/mentors, GET/POST/DELETE /welfare/mentoring/assignments,
  POST /welfare/mentoring/pair, GET/POST /welfare/mentoring/sessions
- Grievance Redressal & SLA Tracking: GET/POST /welfare/grievance-categories,
  GET /welfare/grievances, POST /welfare/grievances, GET /welfare/grievances/{id},
  POST /welfare/grievances/{id}/update, POST /welfare/grievances/{id}/comments
- Self-Service (Student / Parent / Reporter): GET /welfare/my-welfare
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import Student, User
from app.models.welfare import (
    GrievanceCategory,
    GrievanceComment,
    GrievanceTicket,
    MentorAssignment,
    MentoringSession,
)
from app.services.welfare import (
    bulk_pair_mentees,
    ensure_welfare_defaults,
    get_welfare_analytics,
    is_sla_breached,
    submit_grievance_ticket,
)
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped, user_has_permission

router = APIRouter(prefix="/welfare", tags=["welfare"])


class MentorPairIn(BaseModel):
    mentor_user_id: int
    student_ids: list[int] = Field(..., min_length=1)
    academic_year: str = Field("2026-2027")
    notes: str | None = None


class MentoringSessionIn(BaseModel):
    student_id: int
    session_date: date | None = None
    session_type: str = Field("ONE_ON_ONE")  # ONE_ON_ONE | PTM | ACADEMIC_RISK | CAREER_GUIDANCE | COUNSELING
    topics_discussed: str = Field(..., min_length=2, max_length=2000)
    action_plan: str | None = None
    parent_attended: bool = False
    attendance_risk_flag: bool = False
    follow_up_date: date | None = None


class GrievanceCategoryIn(BaseModel):
    code: str = Field(..., min_length=2, max_length=40)
    name: str = Field(..., min_length=2, max_length=150)
    cell_name: str = Field(..., min_length=2, max_length=150)
    sla_hours: int = Field(72, ge=1, le=720)
    is_confidential: bool = False


class GrievanceSubmitIn(BaseModel):
    category_id: int | None = None
    subject: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=5, max_length=4000)
    priority: str = Field("MEDIUM")  # LOW | MEDIUM | HIGH | URGENT
    is_anonymous: bool = False


class GrievanceUpdateIn(BaseModel):
    status: str | None = None  # OPEN | IN_REVIEW | RESOLVED | CLOSED
    priority: str | None = None
    assigned_to_user_id: int | None = None
    resolution_summary: str | None = None


class GrievanceCommentIn(BaseModel):
    comment_text: str = Field(..., min_length=1, max_length=2000)
    is_internal_note: bool = False


def _serialize_ticket(
    t: GrievanceTicket,
    cats: dict[int, GrievanceCategory],
    users: dict[int, User],
    students: dict[int, Student],
    include_internal_notes: bool = True,
    viewer_is_submitter: bool = False,
) -> dict[str, Any]:
    cat = cats.get(t.category_id) if t.category_id else None
    # Preserve true anonymity for confidential whistleblower tickets even for investigators
    if t.is_anonymous and not viewer_is_submitter:
        reporter_label = "Anonymous Reporter"
        stu_roll = None
        stu_name = None
    else:
        u = users.get(t.submitted_by_user_id) if t.submitted_by_user_id else None
        st = students.get(t.student_id) if t.student_id else None
        reporter_label = "Anonymous (You)" if t.is_anonymous else (u.email if u else "Portal User")
        stu_roll = st.roll_no if st else None
        stu_name = st.name if st else None

    comments = [
        {
            "id": c.id,
            "author_label": c.author_label,
            "comment_text": c.comment_text,
            "is_internal_note": c.is_internal_note,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c in sorted(t.comments or [], key=lambda x: x.id)
        if include_internal_notes or not c.is_internal_note
    ]

    assignee = users.get(t.assigned_to_user_id) if t.assigned_to_user_id else None
    return {
        "id": t.id,
        "ticket_no": t.ticket_no,
        "category_id": t.category_id,
        "category_code": cat.code if cat else None,
        "category_name": cat.name if cat else "General",
        "cell_name": cat.cell_name if cat else "Welfare Desk",
        "is_confidential": cat.is_confidential if cat else False,
        "is_anonymous": t.is_anonymous,
        "reporter_label": reporter_label,
        "student_roll_no": stu_roll,
        "student_name": stu_name,
        "subject": t.subject,
        "description": t.description,
        "priority": t.priority,
        "status": t.status,
        "assigned_to_user_id": t.assigned_to_user_id,
        "assigned_to_email": assignee.email if assignee else None,
        "sla_due_at": t.sla_due_at.isoformat() if t.sla_due_at else None,
        "is_sla_breached": is_sla_breached(t),
        "resolved_at": t.resolved_at.isoformat() if t.resolved_at else None,
        "resolution_summary": t.resolution_summary,
        "comments": comments,
    }


# ---------------------------------------------------------------------------
# Analytics & Statutory Cell Presets
# ---------------------------------------------------------------------------
@router.get("/analytics")
async def get_welfare_analytics_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(
        require_permission("welfare.mentoring.manage", "welfare.mentoring.view_assigned", "welfare.grievance.resolve", "welfare.grievance.submit")
    ),
) -> dict[str, Any]:
    if user_has_permission(user, "welfare.mentoring.manage", "welfare.grievance.resolve"):
        data = await get_welfare_analytics(session, tenant_id)
        data["scope"] = "ORG"
        return data

    my_tickets = (
        await session.execute(
            scoped(select(GrievanceTicket), GrievanceTicket, tenant_id).where(
                GrievanceTicket.submitted_by_user_id == user.id
            )
        )
    ).scalars().all()
    return {
        "scope": "SELF",
        "my_open_tickets": sum(1 for t in my_tickets if t.status in ("OPEN", "IN_REVIEW")),
        "my_total_tickets": len(my_tickets),
    }


@router.post("/seed-defaults")
async def seed_welfare_defaults_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.grievance.resolve", "welfare.mentoring.manage")),
) -> dict[str, Any]:
    res = await ensure_welfare_defaults(session, tenant_id, force_missing=True)
    return {"status": "ok", **res}


# ---------------------------------------------------------------------------
# Mentor-Mentee Pairing & Counseling / PTM Sessions
# ---------------------------------------------------------------------------
@router.get("/mentors")
async def list_available_mentors(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.mentoring.manage", "welfare.mentoring.view_assigned")),
) -> list[dict[str, Any]]:
    from app.models.institution import TenantRole, UserRoleAssignment

    users = (
        await session.execute(
            select(User).where(User.college_id == tenant_id, User.is_active.is_(True)).order_by(User.email)
        )
    ).scalars().all()
    assignments_map = {
        ura.user_id: ura
        for ura in (await session.execute(scoped(select(UserRoleAssignment), UserRoleAssignment, tenant_id))).scalars().all()
    }
    roles_map = {
        r.id: r
        for r in (await session.execute(scoped(select(TenantRole), TenantRole, tenant_id))).scalars().all()
    }
    out: list[dict[str, Any]] = []
    for u in users:
        ura = assignments_map.get(u.id)
        tr = roles_map.get(ura.tenant_role_id) if ura and ura.tenant_role_id else None
        if tr and tr.portal_scope in ("STUDENT", "PARENT"):
            continue
        out.append({"id": u.id, "email": u.email, "role": tr.display_name if tr else u.role.value})
    return out


@router.get("/mentoring/assignments")
async def list_mentor_assignments(
    academic_year: str = Query("2026-2027"),
    mentor_user_id: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.mentoring.manage", "welfare.mentoring.view_assigned")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(MentorAssignment), MentorAssignment, tenant_id).where(
        MentorAssignment.academic_year == academic_year,
        MentorAssignment.is_active.is_(True),
    )
    if mentor_user_id is not None:
        stmt = stmt.where(MentorAssignment.mentor_user_id == mentor_user_id)
    rows = (await session.execute(stmt.order_by(MentorAssignment.id.desc()))).scalars().all()

    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    users = {u.id: u for u in (await session.execute(select(User).where(User.college_id == tenant_id))).scalars().all()}
    return [
        {
            "id": a.id,
            "mentor_user_id": a.mentor_user_id,
            "mentor_email": users[a.mentor_user_id].email if a.mentor_user_id in users else None,
            "student_id": a.student_id,
            "student_roll_no": students[a.student_id].roll_no if a.student_id in students else None,
            "student_name": students[a.student_id].name if a.student_id in students else None,
            "academic_year": a.academic_year,
            "assigned_date": a.assigned_date.isoformat(),
            "notes": a.notes,
        }
        for a in rows
    ]


@router.post("/mentoring/pair", status_code=status.HTTP_201_CREATED)
async def pair_mentor_and_students(
    body: MentorPairIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.mentoring.manage")),
) -> dict[str, Any]:
    paired = await bulk_pair_mentees(
        session, tenant_id, body.mentor_user_id, body.student_ids, body.academic_year, body.notes
    )
    return {"paired_count": len(paired), "assignment_ids": [p.id for p in paired]}


@router.delete("/mentoring/assignments/{assign_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_mentor_assignment(
    assign_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.mentoring.manage")),
) -> None:
    row = await require_owned(session, MentorAssignment, assign_id, tenant_id)
    await session.delete(row)
    await session.commit()


@router.get("/mentoring/sessions")
async def list_mentoring_sessions(
    student_id: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.mentoring.manage", "welfare.mentoring.view_assigned")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(MentoringSession), MentoringSession, tenant_id).order_by(MentoringSession.session_date.desc(), MentoringSession.id.desc())
    if student_id is not None:
        stmt = stmt.where(MentoringSession.student_id == student_id)
    rows = (await session.execute(stmt)).scalars().all()
    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    users = {u.id: u for u in (await session.execute(select(User).where(User.college_id == tenant_id))).scalars().all()}

    return [
        {
            "id": s.id,
            "mentor_user_id": s.mentor_user_id,
            "mentor_email": users[s.mentor_user_id].email if s.mentor_user_id in users else None,
            "student_id": s.student_id,
            "student_roll_no": students[s.student_id].roll_no if s.student_id in students else None,
            "student_name": students[s.student_id].name if s.student_id in students else None,
            "session_date": s.session_date.isoformat(),
            "session_type": s.session_type,
            "topics_discussed": s.topics_discussed,
            "action_plan": s.action_plan,
            "parent_attended": s.parent_attended,
            "attendance_risk_flag": s.attendance_risk_flag,
            "follow_up_date": s.follow_up_date.isoformat() if s.follow_up_date else None,
        }
        for s in rows
    ]


@router.post("/mentoring/sessions", status_code=status.HTTP_201_CREATED)
async def log_mentoring_session(
    body: MentoringSessionIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("welfare.mentoring.manage", "welfare.mentoring.view_assigned")),
) -> dict[str, Any]:
    await require_owned(session, Student, body.student_id, tenant_id)
    active_pair = (
        await session.execute(
            scoped(select(MentorAssignment), MentorAssignment, tenant_id).where(
                MentorAssignment.student_id == body.student_id,
                MentorAssignment.is_active.is_(True),
            )
        )
    ).scalar_one_or_none()

    row = MentoringSession(
        tenant_id=tenant_id,
        assignment_id=active_pair.id if active_pair else None,
        mentor_user_id=user.id,
        student_id=body.student_id,
        session_date=body.session_date or date.today(),
        session_type=body.session_type.upper(),
        topics_discussed=body.topics_discussed.strip(),
        action_plan=body.action_plan,
        parent_attended=body.parent_attended,
        attendance_risk_flag=body.attendance_risk_flag,
        follow_up_date=body.follow_up_date,
    )
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return {
        "id": row.id,
        "student_id": row.student_id,
        "session_date": row.session_date.isoformat(),
        "session_type": row.session_type,
    }


# ---------------------------------------------------------------------------
# Grievance Categories, Tickets & Resolution Workflow
# ---------------------------------------------------------------------------
@router.get("/grievance-categories")
async def list_grievance_categories(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.grievance.submit", "welfare.grievance.resolve", "welfare.mentoring.manage")),
) -> list[dict[str, Any]]:
    await ensure_welfare_defaults(session, tenant_id, force_missing=False)
    cats = (
        await session.execute(scoped(select(GrievanceCategory), GrievanceCategory, tenant_id).order_by(GrievanceCategory.id))
    ).scalars().all()
    return [
        {
            "id": c.id,
            "code": c.code,
            "name": c.name,
            "cell_name": c.cell_name,
            "sla_hours": c.sla_hours,
            "is_confidential": c.is_confidential,
        }
        for c in cats
    ]


@router.post("/grievance-categories", status_code=status.HTTP_201_CREATED)
async def create_grievance_category(
    body: GrievanceCategoryIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.grievance.resolve", "welfare.mentoring.manage")),
) -> dict[str, Any]:
    code = body.code.strip().upper()
    dup = (
        await session.execute(scoped(select(GrievanceCategory), GrievanceCategory, tenant_id).where(GrievanceCategory.code == code))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Category code {code} already exists")

    cat = GrievanceCategory(
        tenant_id=tenant_id,
        code=code,
        name=body.name.strip(),
        cell_name=body.cell_name.strip(),
        sla_hours=body.sla_hours,
        is_confidential=body.is_confidential,
    )
    session.add(cat)
    await session.commit()
    await session.refresh(cat)
    return {
        "id": cat.id, "code": cat.code, "name": cat.name,
        "cell_name": cat.cell_name, "sla_hours": cat.sla_hours, "is_confidential": cat.is_confidential,
    }


@router.get("/grievances")
async def list_all_grievances(
    status_filter: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.grievance.resolve")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(GrievanceTicket), GrievanceTicket, tenant_id).order_by(GrievanceTicket.id.desc())
    if status_filter and status_filter.upper() != "ALL":
        stmt = stmt.where(GrievanceTicket.status == status_filter.upper())
    tickets = (await session.execute(stmt)).scalars().all()

    cats = {c.id: c for c in (await session.execute(scoped(select(GrievanceCategory), GrievanceCategory, tenant_id))).scalars().all()}
    users = {u.id: u for u in (await session.execute(select(User).where(User.college_id == tenant_id))).scalars().all()}
    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    return [_serialize_ticket(t, cats, users, students, include_internal_notes=True) for t in tickets]


@router.post("/grievances", status_code=status.HTTP_201_CREATED)
async def file_grievance_ticket(
    body: GrievanceSubmitIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("welfare.grievance.submit", "welfare.grievance.resolve")),
) -> dict[str, Any]:
    linked_stu_id = getattr(user, "_linked_student_id", None)
    ticket = await submit_grievance_ticket(
        session,
        tenant_id,
        user.id,
        linked_stu_id,
        body.category_id,
        body.subject,
        body.description,
        body.priority,
        body.is_anonymous,
    )
    return {
        "id": ticket.id,
        "ticket_no": ticket.ticket_no,
        "status": ticket.status,
        "is_anonymous": ticket.is_anonymous,
        "sla_due_at": ticket.sla_due_at.isoformat(),
    }


@router.get("/grievances/{ticket_id}")
async def get_grievance_detail(
    ticket_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("welfare.grievance.resolve", "welfare.grievance.submit")),
) -> dict[str, Any]:
    t = await require_owned(session, GrievanceTicket, ticket_id, tenant_id)
    is_resolver = user_has_permission(user, "welfare.grievance.resolve")
    is_submitter = t.submitted_by_user_id == user.id
    if not is_resolver and not is_submitter:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not authorized to view this confidential grievance ticket")

    cats = {c.id: c for c in (await session.execute(scoped(select(GrievanceCategory), GrievanceCategory, tenant_id))).scalars().all()}
    users = {u.id: u for u in (await session.execute(select(User).where(User.college_id == tenant_id))).scalars().all()}
    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    return _serialize_ticket(
        t, cats, users, students,
        include_internal_notes=is_resolver,
        viewer_is_submitter=is_submitter and not is_resolver,
    )


@router.post("/grievances/{ticket_id}/update")
async def update_grievance_status(
    ticket_id: int,
    body: GrievanceUpdateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("welfare.grievance.resolve")),
) -> dict[str, Any]:
    t = await require_owned(session, GrievanceTicket, ticket_id, tenant_id)
    if body.status is not None:
        st = body.status.upper().strip()
        if st not in ("OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Invalid ticket status")
        t.status = st
        if st in ("RESOLVED", "CLOSED") and t.resolved_at is None:
            t.resolved_at = datetime.now(timezone.utc)
    if body.priority is not None:
        t.priority = body.priority.upper().strip()
    if body.assigned_to_user_id is not None:
        usr = (
            await session.execute(select(User).where(User.id == body.assigned_to_user_id, User.college_id == tenant_id))
        ).scalar_one_or_none()
        if usr is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Assignee not found in institution")
        t.assigned_to_user_id = usr.id
    if body.resolution_summary is not None:
        t.resolution_summary = body.resolution_summary

    await session.commit()
    await session.refresh(t)
    return {
        "id": t.id,
        "status": t.status,
        "resolved_at": t.resolved_at.isoformat() if t.resolved_at else None,
        "resolution_summary": t.resolution_summary,
    }


@router.post("/grievances/{ticket_id}/comments", status_code=status.HTTP_201_CREATED)
async def add_grievance_comment(
    ticket_id: int,
    body: GrievanceCommentIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("welfare.grievance.resolve", "welfare.grievance.submit")),
) -> dict[str, Any]:
    t = await require_owned(session, GrievanceTicket, ticket_id, tenant_id)
    is_resolver = user_has_permission(user, "welfare.grievance.resolve")
    is_submitter = t.submitted_by_user_id == user.id
    if not is_resolver and not is_submitter:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not authorized to comment on this ticket")
    if body.is_internal_note and not is_resolver:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only Grievance Cell members can post internal investigation notes")

    label = (
        "Anonymous Reporter"
        if (t.is_anonymous and is_submitter and not is_resolver)
        else (f"Committee ({user.email})" if is_resolver else user.email)
    )
    cm = GrievanceComment(
        tenant_id=tenant_id,
        ticket_id=t.id,
        author_user_id=user.id,
        author_label=label,
        comment_text=body.comment_text.strip(),
        is_internal_note=body.is_internal_note,
    )
    session.add(cm)
    await session.commit()
    await session.refresh(cm)
    return {
        "id": cm.id,
        "author_label": cm.author_label,
        "comment_text": cm.comment_text,
        "is_internal_note": cm.is_internal_note,
    }


# ---------------------------------------------------------------------------
# Student / Parent / Self-Service View
# ---------------------------------------------------------------------------
@router.get("/my-welfare")
async def get_my_welfare_portal(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(
        require_permission("welfare.grievance.submit", "welfare.mentoring.manage", "welfare.mentoring.view_assigned", "welfare.grievance.resolve")
    ),
) -> dict[str, Any]:
    linked_stu_id = getattr(user, "_linked_student_id", None)
    users = {u.id: u for u in (await session.execute(select(User).where(User.college_id == tenant_id))).scalars().all()}
    cats = {c.id: c for c in (await session.execute(scoped(select(GrievanceCategory), GrievanceCategory, tenant_id))).scalars().all()}
    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}

    mentor_info = None
    sessions_out: list[dict[str, Any]] = []
    if linked_stu_id:
        pair = (
            await session.execute(
                scoped(select(MentorAssignment), MentorAssignment, tenant_id)
                .where(MentorAssignment.student_id == linked_stu_id, MentorAssignment.is_active.is_(True))
                .order_by(MentorAssignment.id.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if pair and pair.mentor_user_id in users:
            mentor_info = {
                "mentor_email": users[pair.mentor_user_id].email,
                "academic_year": pair.academic_year,
                "assigned_date": pair.assigned_date.isoformat(),
            }
        sess_rows = (
            await session.execute(
                scoped(select(MentoringSession), MentoringSession, tenant_id)
                .where(MentoringSession.student_id == linked_stu_id)
                .order_by(MentoringSession.session_date.desc())
            )
        ).scalars().all()
        sessions_out = [
            {
                "id": s.id,
                "session_date": s.session_date.isoformat(),
                "session_type": s.session_type,
                "topics_discussed": s.topics_discussed,
                "action_plan": s.action_plan,
                "parent_attended": s.parent_attended,
                "follow_up_date": s.follow_up_date.isoformat() if s.follow_up_date else None,
            }
            for s in sess_rows
        ]

    my_tickets = (
        await session.execute(
            scoped(select(GrievanceTicket), GrievanceTicket, tenant_id)
            .where(GrievanceTicket.submitted_by_user_id == user.id)
            .order_by(GrievanceTicket.id.desc())
        )
    ).scalars().all()

    return {
        "student_linked": linked_stu_id is not None,
        "mentor": mentor_info,
        "mentoring_sessions": sessions_out,
        "my_tickets": [
            _serialize_ticket(t, cats, users, students, include_internal_notes=False, viewer_is_submitter=True)
            for t in my_tickets
        ],
    }

