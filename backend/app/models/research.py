"""Research, Publications, Patents, Grants & PG/PhD Supervision Models (Multi-Tenant B2B SaaS).

Primarily active for Colleges, Engineering Institutes & Universities (NAAC Criterion 3 & NBA Criterion 8),
and auto-hidden by default for K-12 Schools (can be enabled dynamically in Institution Config):
- ResearchPublication: Journal (SCI/Scopus/UGC-CARE), Conference, Books with DOI, IF & citations.
- ResearchPatent: Patents (Filed/Published/Granted) with inventors & jurisdiction.
- FundedProject: DST/AICTE/SERB grants & industry consultancy projects.
- ResearchScholar & ScholarMilestone: M.Tech/M.Phil/PhD guide supervision, DC reviews, Synopsis & Viva.
"""
from __future__ import annotations

from datetime import date

from sqlalchemy import Date, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class ResearchPublication(Base, TenantMixin, TimestampMixin):
    """Faculty / institutional scholarly paper, conference proceeding, or book chapter."""
    __tablename__ = "research_publications"

    id: Mapped[int] = mapped_column(primary_key=True)
    faculty_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    author_name: Mapped[str] = mapped_column(String(160))
    co_authors: Mapped[str | None] = mapped_column(String(255), nullable=True)
    title: Mapped[str] = mapped_column(String(350), index=True)
    # JOURNAL | CONFERENCE | BOOK_CHAPTER | MONOGRAPH
    pub_type: Mapped[str] = mapped_column(String(30), default="JOURNAL", index=True)
    # SCI | SCOPUS | UGC_CARE | IEEE | WEB_OF_SCIENCE | OTHER
    indexing: Mapped[str] = mapped_column(String(40), default="SCOPUS", index=True)
    journal_or_venue: Mapped[str] = mapped_column(String(255))
    publication_year: Mapped[int] = mapped_column(Integer, default=2026, index=True)
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027")
    doi: Mapped[str | None] = mapped_column(String(150), nullable=True)
    issn_isbn: Mapped[str | None] = mapped_column(String(60), nullable=True)
    impact_factor: Mapped[float] = mapped_column(Float, default=0.0)
    citations_count: Mapped[int] = mapped_column(Integer, default=0)
    # SUBMITTED | VERIFIED
    verification_status: Mapped[str] = mapped_column(String(20), default="SUBMITTED", index=True)


class ResearchPatent(Base, TenantMixin, TimestampMixin):
    """Institutional / faculty Intellectual Property & patent tracker."""
    __tablename__ = "research_patents"
    __table_args__ = (UniqueConstraint("tenant_id", "application_no", name="uq_research_patent_app"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    faculty_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    application_no: Mapped[str] = mapped_column(String(80), index=True)
    title: Mapped[str] = mapped_column(String(300))
    inventors: Mapped[str] = mapped_column(String(255))
    jurisdiction: Mapped[str] = mapped_column(String(40), default="INDIA")  # INDIA | PCT | US | EPO
    # FILED | PUBLISHED | GRANTED
    status: Mapped[str] = mapped_column(String(30), default="FILED", index=True)
    filing_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    grant_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    commercialization_notes: Mapped[str | None] = mapped_column(String(255), nullable=True)


class FundedProject(Base, TenantMixin, TimestampMixin):
    """Sponsored research grant or industry consultancy project."""
    __tablename__ = "research_funded_projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    pi_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    pi_name: Mapped[str] = mapped_column(String(150))
    project_title: Mapped[str] = mapped_column(String(300))
    # RESEARCH_GRANT | CONSULTANCY | SEED_FUND | INDUSTRY_SPONSORED
    project_type: Mapped[str] = mapped_column(String(40), default="RESEARCH_GRANT")
    funding_agency: Mapped[str] = mapped_column(String(160))
    sanction_ref_no: Mapped[str | None] = mapped_column(String(80), nullable=True)
    sanctioned_amount: Mapped[float] = mapped_column(Float, default=0.0)
    amount_received: Mapped[float] = mapped_column(Float, default=0.0)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # PROPOSED | ONGOING | COMPLETED
    status: Mapped[str] = mapped_column(String(30), default="ONGOING", index=True)


class ResearchScholar(Base, TenantMixin, TimestampMixin):
    """PG (M.Tech/M.Phil) or Doctoral (Ph.D) research scholar supervised by faculty guide."""
    __tablename__ = "research_scholars"
    __table_args__ = (UniqueConstraint("tenant_id", "registration_no", name="uq_research_scholar_reg"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    guide_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    registration_no: Mapped[str] = mapped_column(String(60), index=True)
    scholar_name: Mapped[str] = mapped_column(String(150))
    # PHD | MTECH | MPHIL | STEM_PROJECT
    program_type: Mapped[str] = mapped_column(String(30), default="PHD")
    registration_mode: Mapped[str] = mapped_column(String(20), default="FULL_TIME")  # FULL_TIME | PART_TIME
    guide_name: Mapped[str] = mapped_column(String(150))
    research_area: Mapped[str] = mapped_column(String(255))
    enrollment_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # COURSEWORK | DC_REVIEW | SYNOPSIS_SUBMITTED | THESIS_SUBMITTED | VIVA_COMPLETED | AWARDED
    current_stage: Mapped[str] = mapped_column(String(40), default="COURSEWORK")
    # ACTIVE | AWARDED | DISCONTINUED
    status: Mapped[str] = mapped_column(String(30), default="ACTIVE", index=True)

    milestones: Mapped[list["ScholarMilestone"]] = relationship(
        "ScholarMilestone",
        back_populates="scholar",
        cascade="all, delete-orphan",
        order_by="ScholarMilestone.milestone_date.desc()",
        lazy="selectin",
    )


class ScholarMilestone(Base, TenantMixin, TimestampMixin):
    """Progress milestone (DC Meeting, Synopsis, Thesis Submission, Viva Voce) for a scholar."""
    __tablename__ = "research_scholar_milestones"

    id: Mapped[int] = mapped_column(primary_key=True)
    scholar_id: Mapped[int] = mapped_column(
        ForeignKey("research_scholars.id", ondelete="CASCADE"), index=True
    )
    # ADMISSION | COURSEWORK | DC_REVIEW | PUBLICATION_REQ | SYNOPSIS | THESIS_SUBMISSION | VIVA_VOCE | DEGREE_AWARD
    milestone_type: Mapped[str] = mapped_column(String(40), default="DC_REVIEW")
    milestone_date: Mapped[date] = mapped_column(Date, index=True)
    outcome: Mapped[str] = mapped_column(String(30), default="COMPLETED")  # COMPLETED | SCHEDULED | REVISION_REQUIRED
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)

    scholar: Mapped["ResearchScholar"] = relationship("ResearchScholar", back_populates="milestones")

