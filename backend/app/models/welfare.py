"""Student Support, Mentoring & Grievance Redressal Models (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools and Colleges/Universities:
- MentorAssignment & MentoringSession: NBA Criterion 5 faculty mentor-mentee pairing
  (e.g. 1:20 ratio) & risk counseling logs, or K-12 Class Teacher counseling & PTM notes.
- GrievanceCategory, GrievanceTicket & GrievanceComment: Statutory cells
  (UGC Anti-Ragging, POSH/ICC, SC/ST Cell for Colleges; Anti-Bullying/Child Safety for Schools),
  anonymous reporting, confidential committee investigation notes, and SLA deadline tracking.
"""
from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class MentorAssignment(Base, TenantMixin, TimestampMixin):
    """Faculty / Class-Teacher mentor paired to a student for an academic year."""
    __tablename__ = "welfare_mentor_assignments"
    __table_args__ = (
        UniqueConstraint(
            "tenant_id", "mentor_user_id", "student_id", "academic_year",
            name="uq_welfare_mentor_student_year",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    mentor_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027", index=True)
    assigned_date: Mapped[date] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)


class MentoringSession(Base, TenantMixin, TimestampMixin):
    """Recorded 1-on-1 counseling, academic risk mentoring, or Parent-Teacher Meeting (PTM)."""
    __tablename__ = "welfare_mentoring_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int | None] = mapped_column(
        ForeignKey("welfare_mentor_assignments.id", ondelete="SET NULL"), nullable=True
    )
    mentor_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    session_date: Mapped[date] = mapped_column(Date, index=True)
    # ONE_ON_ONE | PTM | ACADEMIC_RISK | CAREER_GUIDANCE | COUNSELING
    session_type: Mapped[str] = mapped_column(String(30), default="ONE_ON_ONE")
    topics_discussed: Mapped[str] = mapped_column(Text)
    action_plan: Mapped[str | None] = mapped_column(Text, nullable=True)
    parent_attended: Mapped[bool] = mapped_column(Boolean, default=False)
    attendance_risk_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    follow_up_date: Mapped[date | None] = mapped_column(Date, nullable=True)


class GrievanceCategory(Base, TenantMixin, TimestampMixin):
    """Statutory or general grievance cell category with configured resolution SLA."""
    __tablename__ = "welfare_grievance_categories"
    __table_args__ = (UniqueConstraint("tenant_id", "code", name="uq_welfare_grievance_cat_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), index=True)
    name: Mapped[str] = mapped_column(String(150))
    cell_name: Mapped[str] = mapped_column(String(150))
    sla_hours: Mapped[int] = mapped_column(Integer, default=72)
    is_confidential: Mapped[bool] = mapped_column(Boolean, default=False)


class GrievanceTicket(Base, TenantMixin, TimestampMixin):
    """Confidential or trackable grievance / welfare support ticket with SLA tracking."""
    __tablename__ = "welfare_grievance_tickets"
    __table_args__ = (UniqueConstraint("tenant_id", "ticket_no", name="uq_welfare_ticket_no"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_no: Mapped[str] = mapped_column(String(40), index=True)
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("welfare_grievance_categories.id", ondelete="SET NULL"), nullable=True, index=True
    )
    submitted_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    student_id: Mapped[int | None] = mapped_column(
        ForeignKey("students.id", ondelete="SET NULL"), nullable=True, index=True
    )
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=False)
    subject: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text)
    # LOW | MEDIUM | HIGH | URGENT
    priority: Mapped[str] = mapped_column(String(20), default="MEDIUM")
    # OPEN | IN_REVIEW | RESOLVED | CLOSED
    status: Mapped[str] = mapped_column(String(20), default="OPEN", index=True)
    assigned_to_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    sla_due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolution_summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    comments: Mapped[list["GrievanceComment"]] = relationship(
        "GrievanceComment", back_populates="ticket", cascade="all, delete-orphan", lazy="selectin"
    )


class GrievanceComment(Base, TenantMixin, TimestampMixin):
    """Thread reply or internal committee investigation note on a GrievanceTicket."""
    __tablename__ = "welfare_grievance_comments"

    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(
        ForeignKey("welfare_grievance_tickets.id", ondelete="CASCADE"), index=True
    )
    author_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    author_label: Mapped[str] = mapped_column(String(120))
    comment_text: Mapped[str] = mapped_column(Text)
    is_internal_note: Mapped[bool] = mapped_column(Boolean, default=False)

    ticket: Mapped["GrievanceTicket"] = relationship("GrievanceTicket", back_populates="comments")

