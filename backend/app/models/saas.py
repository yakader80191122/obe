from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class DemoLead(Base, TimestampMixin):
    """Commercial demo & sales inquiry captured from the public landing page."""

    __tablename__ = "demo_leads"

    id: Mapped[int] = mapped_column(primary_key=True)
    institution_name: Mapped[str] = mapped_column(String(200), nullable=False)
    contact_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    institution_type: Mapped[str] = mapped_column(String(50), default="ENGINEERING_TECH", nullable=False)
    student_count_band: Mapped[str | None] = mapped_column(String(60), nullable=True)
    message: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="NEW", nullable=False, index=True)


class PasswordResetToken(Base, TimestampMixin):
    """Single-use hashed password reset token for self-service recovery."""

    __tablename__ = "password_reset_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SubscriptionPlan(Base, TimestampMixin):
    """Commercial SaaS pricing tier persisted in the database."""

    __tablename__ = "subscription_plans"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    price_inr_monthly: Mapped[int] = mapped_column(Integer, nullable=False, default=15000)
    max_students: Mapped[int] = mapped_column(Integer, nullable=False, default=500)
    max_departments: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    department_limit_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Up to 10 Depts")
    ai_remediation: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cqi_engine: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    custom_export: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class TenantSubscription(Base, TimestampMixin):
    """Per-college SaaS subscription status, trial window, and active tier."""

    __tablename__ = "tenant_subscriptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    college_id: Mapped[int] = mapped_column(
        ForeignKey("colleges.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    plan_id: Mapped[int] = mapped_column(ForeignKey("subscription_plans.id"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="TRIAL", index=True)
    billing_cycle: Mapped[str] = mapped_column(String(20), nullable=False, default="MONTHLY")
    trial_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    current_period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    payment_gateway_ref: Mapped[str | None] = mapped_column(String(120), nullable=True)


class SubscriptionInvoice(Base, TimestampMixin):
    """GST-ready billing invoice ledger entry generated for tenant upgrades and renewals."""

    __tablename__ = "subscription_invoices"

    id: Mapped[int] = mapped_column(primary_key=True)
    college_id: Mapped[int] = mapped_column(
        ForeignKey("colleges.id", ondelete="CASCADE"), nullable=False, index=True
    )
    plan_id: Mapped[int] = mapped_column(ForeignKey("subscription_plans.id"), nullable=False)
    invoice_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    billing_cycle: Mapped[str] = mapped_column(String(20), nullable=False, default="MONTHLY")
    subtotal_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    gst_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    total_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="PAID")
    payment_method: Mapped[str] = mapped_column(String(40), nullable=False, default="ONLINE_CHECKOUT")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class AuditLog(Base, TimestampMixin):
    """Persistent security & mutation audit trail across tenants and platform admins."""

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    college_id: Mapped[int | None] = mapped_column(
        ForeignKey("colleges.id", ondelete="SET NULL"), nullable=True, index=True
    )
    actor_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    action: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(60), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(60), nullable=True)
    severity: Mapped[str] = mapped_column(String(20), nullable=False, default="INFO", index=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)


class NotificationLog(Base, TimestampMixin):
    """Transactional email/webhook delivery ledger with graceful outbox logging fallback."""

    __tablename__ = "notification_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    college_id: Mapped[int | None] = mapped_column(
        ForeignKey("colleges.id", ondelete="SET NULL"), nullable=True, index=True
    )
    channel: Mapped[str] = mapped_column(String(30), nullable=False, default="EMAIL")
    recipient: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    body_preview: Mapped[str | None] = mapped_column(Text, nullable=True)
    delivery_status: Mapped[str] = mapped_column(String(30), nullable=False, default="LOGGED")
    provider_message: Mapped[str | None] = mapped_column(String(255), nullable=True)
