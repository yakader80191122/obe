"""Placement & Student Career Progression Models (Multi-Tenant B2B SaaS).

Decoupled module for NBA Criterion 4 (Student Performance & Progression):
- Corporate Recruiters & Campus Drives.
- Student Placement & Internship Offers.
- Higher Studies & Entrepreneurship Progression records.
"""
from __future__ import annotations

from datetime import date
import enum
from sqlalchemy import Date, Enum as SAEnum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class DriveType(str, enum.Enum):
    ON_CAMPUS = "ON_CAMPUS"
    OFF_CAMPUS = "OFF_CAMPUS"
    POOL_CAMPUS = "POOL_CAMPUS"


class OfferType(str, enum.Enum):
    PLACEMENT = "PLACEMENT"
    INTERNSHIP = "INTERNSHIP"
    PPO = "PPO"


class OfferStatus(str, enum.Enum):
    OFFERED = "OFFERED"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"
    JOINED = "JOINED"


class ProgressionType(str, enum.Enum):
    HIGHER_STUDIES = "HIGHER_STUDIES"
    ENTREPRENEURSHIP = "ENTREPRENEURSHIP"


class Company(Base, TenantMixin, TimestampMixin):
    """Corporate recruiter partner profile."""
    __tablename__ = "placement_companies"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), index=True)
    industry: Mapped[str] = mapped_column(String(100), default="Information Technology")
    website: Mapped[str | None] = mapped_column(String(255), nullable=True)
    contact_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    contact_phone: Mapped[str | None] = mapped_column(String(50), nullable=True)


class PlacementDrive(Base, TenantMixin, TimestampMixin):
    """Campus recruitment drive organized by the college."""
    __tablename__ = "placement_drives"

    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("placement_companies.id"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    academic_year: Mapped[str] = mapped_column(String(50), default="2026-2027", index=True)
    drive_date: Mapped[date] = mapped_column(Date)
    drive_type: Mapped[DriveType] = mapped_column(
        SAEnum(DriveType, name="drive_type"),
        default=DriveType.ON_CAMPUS,
    )
    job_role: Mapped[str] = mapped_column(String(150))
    ctc_lpa: Mapped[float] = mapped_column(Float, default=0.0)
    min_cgpa: Mapped[float] = mapped_column(Float, default=6.0)
    eligible_departments: Mapped[str | None] = mapped_column(String(255), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)


class StudentPlacementOffer(Base, TenantMixin, TimestampMixin):
    """Individual job, internship, or PPO offer received by a student."""
    __tablename__ = "placement_offers"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("placement_companies.id"), index=True)
    drive_id: Mapped[int | None] = mapped_column(ForeignKey("placement_drives.id"), nullable=True, index=True)

    academic_year: Mapped[str] = mapped_column(String(50), default="2026-2027", index=True)
    offer_type: Mapped[OfferType] = mapped_column(
        SAEnum(OfferType, name="offer_type"),
        default=OfferType.PLACEMENT,
    )
    job_role: Mapped[str] = mapped_column(String(150))
    ctc_lpa: Mapped[float] = mapped_column(Float, default=0.0)
    offer_date: Mapped[date] = mapped_column(Date)
    offer_letter_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[OfferStatus] = mapped_column(
        SAEnum(OfferStatus, name="offer_status"),
        default=OfferStatus.ACCEPTED,
    )


class StudentProgression(Base, TenantMixin, TimestampMixin):
    """Student progression to Higher Studies or Entrepreneurship (NBA Criterion 4.5 & 4.6)."""
    __tablename__ = "placement_progressions"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    academic_year: Mapped[str] = mapped_column(String(50), default="2026-2027", index=True)
    progression_type: Mapped[ProgressionType] = mapped_column(
        SAEnum(ProgressionType, name="progression_type"),
        default=ProgressionType.HIGHER_STUDIES,
    )
    institution_or_startup: Mapped[str] = mapped_column(String(255))
    program_or_sector: Mapped[str] = mapped_column(String(255))
    exam_qualified: Mapped[str | None] = mapped_column(String(100), nullable=True)  # GATE, GRE, CAT, etc.
    proof_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
