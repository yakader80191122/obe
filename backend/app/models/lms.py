"""Teaching-Learning & LMS Models (Multi-Tenant B2B SaaS).

Decoupled module for NBA Criterion 2 (Teaching-Learning Processes):
- Lecture Delivery Log (daily lecture logs tagged to COs and pedagogy).
- Course Material Repository (digital lecture notes, slides, video references tagged to COs).
"""
from __future__ import annotations

from datetime import date
import enum
from sqlalchemy import Date, Enum as SAEnum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class PedagogyType(str, enum.Enum):
    CHALK_AND_TALK = "CHALK_AND_TALK"
    PPT_PRESENTATION = "PPT_PRESENTATION"
    BLENDED_LEARNING = "BLENDED_LEARNING"
    CASE_STUDY = "CASE_STUDY"
    PROBLEM_SOLVING = "PROBLEM_SOLVING"
    FLIPPED_CLASSROOM = "FLIPPED_CLASSROOM"
    LAB_DEMONSTRATION = "LAB_DEMONSTRATION"
    GROUP_DISCUSSION = "GROUP_DISCUSSION"


class MaterialType(str, enum.Enum):
    LECTURE_NOTES = "LECTURE_NOTES"
    PRESENTATION_SLIDES = "PRESENTATION_SLIDES"
    VIDEO_LECTURE = "VIDEO_LECTURE"
    REFERENCE_ARTICLE = "REFERENCE_ARTICLE"
    ASSIGNMENT_BRIEF = "ASSIGNMENT_BRIEF"
    LAB_MANUAL = "LAB_MANUAL"


class LectureDeliveryLog(Base, TenantMixin, TimestampMixin):
    """Daily lecture delivery record entered by course instructors."""
    __tablename__ = "lms_lecture_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    faculty_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    co_id: Mapped[int | None] = mapped_column(ForeignKey("cos.id"), nullable=True, index=True)

    term: Mapped[str] = mapped_column(String(50), default="2026-Odd", index=True)
    lecture_no: Mapped[int] = mapped_column(Integer)
    delivery_date: Mapped[date] = mapped_column(Date)
    unit: Mapped[int] = mapped_column(Integer, default=1)
    topic: Mapped[str] = mapped_column(String(255))
    pedagogy: Mapped[PedagogyType] = mapped_column(
        SAEnum(PedagogyType, name="pedagogy_type"),
        default=PedagogyType.CHALK_AND_TALK,
    )
    duration_minutes: Mapped[int] = mapped_column(Integer, default=60)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)


class CourseMaterial(Base, TenantMixin, TimestampMixin):
    """Digital course material, lecture notes, and reference links."""
    __tablename__ = "lms_course_materials"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    uploaded_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    co_id: Mapped[int | None] = mapped_column(ForeignKey("cos.id"), nullable=True, index=True)

    title: Mapped[str] = mapped_column(String(255))
    unit: Mapped[int] = mapped_column(Integer, default=1)
    material_type: Mapped[MaterialType] = mapped_column(
        SAEnum(MaterialType, name="material_type"),
        default=MaterialType.LECTURE_NOTES,
    )
    file_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    external_link: Mapped[str | None] = mapped_column(String(500), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
