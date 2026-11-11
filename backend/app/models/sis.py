"""Student Information System (SIS) Models — Profiles & Document Vault (Multi-Tenant SaaS).

Extends the core Student table 1:1 without altering existing Core OBE schemas:
- StudentProfile: Comprehensive demographic, guardian, medical, dynamic custom metadata.
- StudentDocumentRequirement: Configurable document checklists per school / college.
- StudentDocument: Secure uploaded PDFs/images and verification audit trail.
"""
from __future__ import annotations

from datetime import date, datetime
from sqlalchemy import (
    Boolean, Date, DateTime, ForeignKey, Integer, JSON, LargeBinary, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class StudentProfile(Base, TenantMixin, TimestampMixin):
    """Extended 360-degree profile for any student across K-12 Schools & Colleges."""
    __tablename__ = "student_profiles"
    __table_args__ = (UniqueConstraint("tenant_id", "student_id", name="uq_student_profile_tenant_student"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    admission_no: Mapped[str | None] = mapped_column(String(60), nullable=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(30), nullable=True)
    blood_group: Mapped[str | None] = mapped_column(String(15), nullable=True)
    category_quota: Mapped[str | None] = mapped_column(String(60), nullable=True)
    nationality: Mapped[str | None] = mapped_column(String(60), default="Indian", nullable=True)

    address_line: Mapped[str | None] = mapped_column(Text, nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    state: Mapped[str | None] = mapped_column(String(100), nullable=True)
    pincode: Mapped[str | None] = mapped_column(String(20), nullable=True)

    guardian_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    guardian_relation: Mapped[str | None] = mapped_column(String(50), nullable=True)
    guardian_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    guardian_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    emergency_contact: Mapped[str | None] = mapped_column(String(120), nullable=True)

    photo_data_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    academic_status: Mapped[str] = mapped_column(String(30), default="ACTIVE")  # ACTIVE|PROMOTED|GRADUATED|ALUMNI|TRANSFERRED
    section_or_batch: Mapped[str | None] = mapped_column(String(80), nullable=True)

    # Dynamic custom attributes keyed by TenantInstitutionConfig.student_custom_fields
    extra_attributes: Mapped[dict] = mapped_column(JSON, default=dict)


class StudentDocumentRequirement(Base, TenantMixin, TimestampMixin):
    """Required document checklist item configured by an institution."""
    __tablename__ = "student_document_requirements"
    __table_args__ = (UniqueConstraint("tenant_id", "doc_type", name="uq_doc_req_tenant_type"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    doc_type: Mapped[str] = mapped_column(String(60))
    label: Mapped[str] = mapped_column(String(150))
    is_mandatory: Mapped[bool] = mapped_column(Boolean, default=True)
    applicable_to: Mapped[str] = mapped_column(String(40), default="ALL")  # ALL | SCHOOL_K12 | UG | PG


class StudentDocument(Base, TenantMixin, TimestampMixin):
    """Uploaded student document + verification audit state."""
    __tablename__ = "student_documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    doc_type: Mapped[str] = mapped_column(String(60), index=True)
    title: Mapped[str] = mapped_column(String(200))
    document_number: Mapped[str | None] = mapped_column(String(100), nullable=True)

    file_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mime_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    file_blob: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    external_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    status: Mapped[str] = mapped_column(String(20), default="PENDING", index=True)  # PENDING | VERIFIED | REJECTED
    verified_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)

