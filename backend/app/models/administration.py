"""Administration, Fixed Assets, Vendors, Purchase Requisitions & Compliance DMS Models.

Dynamic across K-12 Schools and Colleges/Universities:
- AssetItem & AssetMaintenanceLog: School smartboards/furniture/sports or College lab CNC/servers,
  warranty & AMC expiry reminders.
- Vendor & PurchaseRequisition: Approved vendor directory + multi-stage workflow
  (DRAFT -> HOD_APPROVED -> FINANCE_CLEARED -> PO_ISSUED).
- InstitutionDocument & MemorandumOfUnderstanding: Compliance DMS (Affiliation Orders,
  NBA/NAAC Certs, Fire Safety NOCs, BoS Minutes, Industry MoUs) with 60-day renewal alerts.
"""
from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy import (
    JSON, Boolean, Date, Float, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class AssetItem(Base, TenantMixin, TimestampMixin):
    """Fixed asset or campus inventory register entry."""
    __tablename__ = "admin_assets"
    __table_args__ = (UniqueConstraint("tenant_id", "asset_tag", name="uq_admin_asset_tag"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    asset_tag: Mapped[str] = mapped_column(String(50), index=True)
    name: Mapped[str] = mapped_column(String(200), index=True)
    # IT | LAB_EQUIPMENT | FURNITURE | SMARTBOARD | SPORTS | SAFETY | OTHER
    category: Mapped[str] = mapped_column(String(40), default="IT", index=True)
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    location_room: Mapped[str | None] = mapped_column(String(120), nullable=True)
    serial_no: Mapped[str | None] = mapped_column(String(100), nullable=True)
    purchase_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    purchase_value: Mapped[float] = mapped_column(Float, default=0.0)
    warranty_expiry: Mapped[date | None] = mapped_column(Date, nullable=True)
    amc_expiry: Mapped[date | None] = mapped_column(Date, nullable=True)
    # GOOD | UNDER_MAINTENANCE | DAMAGED | DISPOSED
    condition: Mapped[str] = mapped_column(String(30), default="GOOD", index=True)

    maintenance_logs: Mapped[list["AssetMaintenanceLog"]] = relationship(
        "AssetMaintenanceLog",
        back_populates="asset",
        cascade="all, delete-orphan",
        order_by="AssetMaintenanceLog.service_date.desc()",
        lazy="selectin",
    )


class AssetMaintenanceLog(Base, TenantMixin, TimestampMixin):
    """Preventive AMC, repair, or calibration log against a fixed asset."""
    __tablename__ = "admin_asset_maintenance"

    id: Mapped[int] = mapped_column(primary_key=True)
    asset_id: Mapped[int] = mapped_column(ForeignKey("admin_assets.id", ondelete="CASCADE"), index=True)
    service_date: Mapped[date] = mapped_column(Date, index=True)
    # PREVENTIVE_AMC | REPAIR | CALIBRATION | UPGRADE
    service_type: Mapped[str] = mapped_column(String(40), default="PREVENTIVE_AMC")
    vendor_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    cost: Mapped[float] = mapped_column(Float, default=0.0)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    next_service_due: Mapped[date | None] = mapped_column(Date, nullable=True)

    asset: Mapped["AssetItem"] = relationship("AssetItem", back_populates="maintenance_logs")


class Vendor(Base, TenantMixin, TimestampMixin):
    """Approved supplier / contractor directory with GSTIN & bank metadata."""
    __tablename__ = "admin_vendors"
    __table_args__ = (UniqueConstraint("tenant_id", "vendor_code", name="uq_admin_vendor_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    vendor_code: Mapped[str] = mapped_column(String(40), index=True)
    name: Mapped[str] = mapped_column(String(180), index=True)
    # IT_HARDWARE | LAB_SUPPLIES | FURNITURE | AMC_MAINTENANCE | STATIONERY_PRINTING | SAFETY
    category: Mapped[str] = mapped_column(String(50), default="IT_HARDWARE")
    gstin: Mapped[str | None] = mapped_column(String(30), nullable=True)
    contact_person: Mapped[str | None] = mapped_column(String(120), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    bank_account_info: Mapped[str | None] = mapped_column(String(200), nullable=True)
    is_approved: Mapped[bool] = mapped_column(Boolean, default=True)


class PurchaseRequisition(Base, TenantMixin, TimestampMixin):
    """Multi-stage Purchase Requisition (DRAFT -> HOD_APPROVED -> FINANCE_CLEARED -> PO_ISSUED)."""
    __tablename__ = "admin_purchase_requisitions"
    __table_args__ = (UniqueConstraint("tenant_id", "req_no", name="uq_admin_pr_no"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    req_no: Mapped[str] = mapped_column(String(40), index=True)
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    vendor_id: Mapped[int | None] = mapped_column(
        ForeignKey("admin_vendors.id", ondelete="SET NULL"), nullable=True, index=True
    )
    requested_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(220))
    items_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    total_estimated_amount: Mapped[float] = mapped_column(Float, default=0.0)
    # DRAFT | HOD_APPROVED | FINANCE_CLEARED | PO_ISSUED | REJECTED
    status: Mapped[str] = mapped_column(String(30), default="DRAFT", index=True)
    po_number: Mapped[str | None] = mapped_column(String(60), nullable=True)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    approved_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class InstitutionDocument(Base, TenantMixin, TimestampMixin):
    """Institutional Document Management System (DMS) for statutory & compliance records."""
    __tablename__ = "admin_institution_documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    doc_code: Mapped[str] = mapped_column(String(50), index=True)
    title: Mapped[str] = mapped_column(String(220), index=True)
    # AFFILIATION_ORDER | ACCREDITATION_CERT | FIRE_SAFETY_NOC | BUILDING_SAFETY | BOS_MINUTES | STATUTORY_AUDIT | OTHER
    category: Mapped[str] = mapped_column(String(50), default="AFFILIATION_ORDER", index=True)
    issuing_authority: Mapped[str | None] = mapped_column(String(160), nullable=True)
    version: Mapped[str] = mapped_column(String(20), default="v1.0")
    issue_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    external_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    file_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mime_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    file_blob: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    uploaded_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)


class MemorandumOfUnderstanding(Base, TenantMixin, TimestampMixin):
    """Industry / Academic MoU registry with expiry tracking."""
    __tablename__ = "admin_mous"

    id: Mapped[int] = mapped_column(primary_key=True)
    partner_name: Mapped[str] = mapped_column(String(200), index=True)
    # INDUSTRY | ACADEMIC_UNIVERSITY | RESEARCH_LAB | NGO_COMMUNITY | EDTECH
    partner_type: Mapped[str] = mapped_column(String(40), default="INDUSTRY")
    purpose: Mapped[str] = mapped_column(String(300))
    signed_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    coordinator_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    activities_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", index=True)  # ACTIVE | EXPIRED | RENEWAL_PENDING

