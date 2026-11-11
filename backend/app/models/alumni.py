"""Alumni Network, Events, Contributions & OBE Survey Outreach Models (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools and Colleges/Universities:
- AlumniProfile: Graduated students migrated from Regulation/Class cohorts or registered directly,
  storing career/company, higher studies, city chapter, LinkedIn & mentorship availability.
- AlumniEvent & AlumniEventRegistration: Annual meets, Heritage Days, Career Talks & RSVPs.
- AlumniContribution: Financial endowments, scholarships, books/lab equipment & guest lectures
  tracked for NAAC Criterion 5.4 audit reporting.
"""
from __future__ import annotations

from datetime import date

from sqlalchemy import Boolean, Date, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class AlumniProfile(Base, TenantMixin, TimestampMixin):
    """Verified alumnus / alumna directory record."""
    __tablename__ = "alumni_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int | None] = mapped_column(
        ForeignKey("students.id", ondelete="SET NULL"), nullable=True, index=True
    )
    roll_no: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    full_name: Mapped[str] = mapped_column(String(160), index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    graduation_year: Mapped[int] = mapped_column(Integer, default=2025, index=True)
    program_or_grade: Mapped[str | None] = mapped_column(String(140), nullable=True)
    chapter: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    current_company: Mapped[str | None] = mapped_column(String(160), nullable=True)
    designation: Mapped[str | None] = mapped_column(String(140), nullable=True)
    higher_studies: Mapped[str | None] = mapped_column(String(200), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    linkedin_url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    is_mentor_volunteer: Mapped[bool] = mapped_column(Boolean, default=False)
    referral_open: Mapped[bool] = mapped_column(Boolean, default=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=True)


class AlumniEvent(Base, TenantMixin, TimestampMixin):
    """Alumni meet, heritage day, career talk, or chapter gathering."""
    __tablename__ = "alumni_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(220))
    # ANNUAL_MEET | HERITAGE_DAY | WEBINAR | CAREER_TALK | CHAPTER_MEET | JOB_REFERRAL_DRIVE
    event_type: Mapped[str] = mapped_column(String(40), default="ANNUAL_MEET", index=True)
    event_date: Mapped[date] = mapped_column(Date, index=True)
    location_or_link: Mapped[str] = mapped_column(String(255))
    chapter: Mapped[str | None] = mapped_column(String(100), nullable=True)
    speaker_alumni_id: Mapped[int | None] = mapped_column(
        ForeignKey("alumni_profiles.id", ondelete="SET NULL"), nullable=True
    )
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="UPCOMING", index=True)  # UPCOMING | COMPLETED | CANCELLED

    registrations: Mapped[list["AlumniEventRegistration"]] = relationship(
        "AlumniEventRegistration", back_populates="event", cascade="all, delete-orphan", lazy="selectin"
    )


class AlumniEventRegistration(Base, TenantMixin, TimestampMixin):
    """Alumni RSVP / attendance entry for an AlumniEvent."""
    __tablename__ = "alumni_event_registrations"
    __table_args__ = (
        UniqueConstraint("tenant_id", "event_id", "alumni_id", name="uq_alumni_event_rsvp"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("alumni_events.id", ondelete="CASCADE"), index=True)
    alumni_id: Mapped[int] = mapped_column(ForeignKey("alumni_profiles.id", ondelete="CASCADE"), index=True)
    rsvp_status: Mapped[str] = mapped_column(String(20), default="GOING")  # GOING | MAYBE | ATTENDED
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)

    event: Mapped["AlumniEvent"] = relationship("AlumniEvent", back_populates="registrations")


class AlumniContribution(Base, TenantMixin, TimestampMixin):
    """Financial or non-financial alumni contribution logged for NAAC Metric 5.4."""
    __tablename__ = "alumni_contributions"

    id: Mapped[int] = mapped_column(primary_key=True)
    alumni_id: Mapped[int] = mapped_column(ForeignKey("alumni_profiles.id", ondelete="CASCADE"), index=True)
    # FINANCIAL_ENDOWMENT | SCHOLARSHIP_FUND | BOOKS_EQUIPMENT | GUEST_LECTURE | INTERNSHIP_REFERRAL
    contribution_type: Mapped[str] = mapped_column(String(40), default="FINANCIAL_ENDOWMENT", index=True)
    title: Mapped[str] = mapped_column(String(220))
    amount_value: Mapped[float] = mapped_column(Float, default=0.0)
    contribution_date: Mapped[date] = mapped_column(Date, index=True)
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027")
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)

