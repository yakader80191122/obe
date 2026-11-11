"""Universal Institution Configuration & Dynamic RBAC Models (Multi-Tenant SaaS).

Allows every tenant to operate dynamically as:
- K-12 School (CBSE / ICSE / State Board)
- Autonomous Arts & Science College
- Engineering / Technical Institute
- Multi-Disciplinary University

And defines tenant-customizable Dynamic Roles & Granular Permissions (Dynamic RBAC)
while remaining 100% backward-compatible with legacy Core OBE roles.
"""
from __future__ import annotations

from sqlalchemy import Boolean, ForeignKey, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class TenantInstitutionConfig(Base, TenantMixin, TimestampMixin):
    """Per-tenant configuration driving dynamic terminology, module flags, and custom fields."""
    __tablename__ = "tenant_institution_configs"
    __table_args__ = (UniqueConstraint("tenant_id", name="uq_institution_config_tenant"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    # "SCHOOL_K12" | "ARTS_SCIENCE" | "ENGINEERING_TECH" | "UNIVERSITY_PG"
    institution_type: Mapped[str] = mapped_column(String(50), default="ENGINEERING_TECH")
    terminology: Mapped[dict] = mapped_column(JSON, default=dict)
    enabled_modules: Mapped[dict] = mapped_column(JSON, default=dict)
    student_custom_fields: Mapped[list] = mapped_column(JSON, default=list)
    portal_settings: Mapped[dict] = mapped_column(JSON, default=dict)


class TenantRole(Base, TenantMixin, TimestampMixin):
    """Institution-specific dynamic role with granular module permissions."""
    __tablename__ = "tenant_roles"
    __table_args__ = (UniqueConstraint("tenant_id", "code", name="uq_tenant_role_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(60), index=True)
    display_name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # "ADMIN" | "FACULTY" | "CUSTOM_STAFF" | "STUDENT" | "PARENT"
    portal_scope: Mapped[str] = mapped_column(String(30), default="CUSTOM_STAFF")
    is_system: Mapped[bool] = mapped_column(Boolean, default=False)
    permissions: Mapped[list] = mapped_column(JSON, default=list)


class UserRoleAssignment(Base, TenantMixin, TimestampMixin):
    """Optional dynamic role binding for a User (preserves User.role enum compatibility)."""
    __tablename__ = "user_role_assignments"
    __table_args__ = (UniqueConstraint("user_id", name="uq_user_role_assignment_user"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    tenant_role_id: Mapped[int] = mapped_column(ForeignKey("tenant_roles.id", ondelete="CASCADE"), index=True)
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True
    )
    linked_student_id: Mapped[int | None] = mapped_column(
        ForeignKey("students.id", ondelete="SET NULL"), nullable=True, index=True
    )

    tenant_role: Mapped["TenantRole"] = relationship("TenantRole", lazy="selectin")

