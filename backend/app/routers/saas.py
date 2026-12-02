"""Commercial SaaS Billing, Plans, Subscriptions & Quotas Router."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import secrets

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import engine, get_session
from app.enums import Role
from app.models import (
    College,
    Course,
    Department,
    Enrollment,
    Program,
    Regulation,
    Student,
    TenantRole,
    User,
    UserRoleAssignment,
)
from app.models.attendance import AttendanceSession
from app.models.saas import AuditLog, NotificationLog, SubscriptionInvoice, SubscriptionPlan, TenantSubscription
from app.services.notifications import send_notification
from app.services.saas import (
    compute_trial_days_left,
    create_subscription_invoice,
    get_or_create_tenant_subscription,
    get_tenant_usage_counts,
    record_audit_log,
    resolve_plan_by_key,
    seed_default_plans,
    serialize_audit_log,
    serialize_invoice,
    serialize_notification_log,
    serialize_plan,
    slugify_plan_code,
)
from app.tenancy import get_tenant_id, require_roles

router = APIRouter(prefix="/saas", tags=["saas"])

_super_admin = require_roles(Role.SUPER_ADMIN)
_any_tenant_user = require_roles(
    Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY
)
_billing_admin = require_roles(Role.IQAC, perm="institution.settings")


class PlanCreateIn(BaseModel):
    code: str | None = Field(default=None, max_length=40)
    name: str = Field(min_length=2, max_length=120)
    price_inr_monthly: int = Field(ge=0)
    max_students: int = Field(default=5000, ge=1)
    max_departments: int = Field(default=25, ge=1)
    department_limit_label: str = Field(default="Up to 25 Depts", max_length=80)
    ai_remediation: bool = True
    cqi_engine: bool = True
    custom_export: bool = True


class PlanUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    price_inr_monthly: int | None = Field(default=None, ge=0)
    max_students: int | None = Field(default=None, ge=1)
    max_departments: int | None = Field(default=None, ge=1)
    department_limit_label: str | None = Field(default=None, max_length=80)
    ai_remediation: bool | None = None
    cqi_engine: bool | None = None
    custom_export: bool | None = None
    is_active: bool | None = None


class TenantSubscriptionPatchIn(BaseModel):
    plan_code: str | None = None
    status: str | None = Field(default=None, description="TRIAL, ACTIVE, SUSPENDED, CANCELLED")
    billing_cycle: str | None = Field(default=None, description="MONTHLY or ANNUAL")
    extend_trial_days: int | None = Field(default=None, ge=1, le=90)
    generate_invoice: bool = False


class SelfCheckoutIn(BaseModel):
    plan_code: str = Field(min_length=1, max_length=80)
    billing_cycle: str = Field(default="MONTHLY")
    payment_method: str = Field(default="ONLINE_CHECKOUT", max_length=40)
    mark_paid: bool = True


class AdminInvoiceCreateIn(BaseModel):
    college_id: int
    plan_code: str = Field(min_length=1, max_length=80)
    billing_cycle: str = Field(default="MONTHLY")
    status: str = Field(default="UNPAID", pattern="^(PAID|UNPAID|PENDING|OVERDUE)$")
    payment_method: str = Field(default="BANK_TRANSFER_NEFT", max_length=40)
    notes: str | None = Field(default=None, max_length=500)


class AdminInvoicePatchIn(BaseModel):
    status: str = Field(pattern="^(PAID|UNPAID|PENDING|OVERDUE|CANCELLED)$")
    payment_method: str | None = Field(default=None, max_length=40)
    notes: str | None = Field(default=None, max_length=500)
    sync_subscription: bool = True


@router.get("/plans")
async def list_plans(session: AsyncSession = Depends(get_session)) -> list[dict]:
    """List commercial subscription tiers from the database (seeded with defaults on first call)."""
    plans = await seed_default_plans(session)
    return [serialize_plan(p) for p in plans if p.is_active]


@router.post("/plans", status_code=status.HTTP_201_CREATED)
async def create_plan(
    body: PlanCreateIn,
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_super_admin),
) -> dict:
    """Create a custom commercial SaaS tier (Super Admin only)."""
    code = slugify_plan_code(body.code or body.name)
    exists = (
        await session.execute(select(SubscriptionPlan).where(SubscriptionPlan.code == code))
    ).scalar_one_or_none()
    if exists is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Plan code '{code}' already exists")

    plan = SubscriptionPlan(
        code=code,
        name=body.name.strip(),
        price_inr_monthly=body.price_inr_monthly,
        max_students=body.max_students,
        max_departments=body.max_departments,
        department_limit_label=body.department_limit_label.strip(),
        ai_remediation=body.ai_remediation,
        cqi_engine=body.cqi_engine,
        custom_export=body.custom_export,
        is_active=True,
    )
    session.add(plan)
    await session.commit()
    await session.refresh(plan)
    return serialize_plan(plan)


@router.put("/plans/{plan_id}")
async def update_plan(
    plan_id: int,
    body: PlanUpdateIn,
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_super_admin),
) -> dict:
    """Update SaaS plan pricing, feature flags, or quotas (Super Admin only)."""
    plan = await session.get(SubscriptionPlan, plan_id)
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Subscription plan not found")

    for field in (
        "name",
        "price_inr_monthly",
        "max_students",
        "max_departments",
        "department_limit_label",
        "ai_remediation",
        "cqi_engine",
        "custom_export",
        "is_active",
    ):
        val = getattr(body, field)
        if val is not None:
            setattr(plan, field, val)

    await session.commit()
    await session.refresh(plan)
    return serialize_plan(plan)


@router.get("/analytics")
async def get_saas_analytics(
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_super_admin),
) -> dict:
    """Real database SaaS MRR, ARR, tier breakdown, and invoice ledger (Super Admin)."""
    plans = await seed_default_plans(session)
    plan_map = {p.id: p for p in plans}
    colleges = (await session.execute(select(College).order_by(College.id.asc()))).scalars().all()

    mrr_inr = 0
    active_paid_count = 0
    trial_count = 0
    suspended_count = 0
    tier_counts: dict[str, int] = {p.code: 0 for p in plans}
    tenant_rows = []

    for c in colleges:
        sub, plan = await get_or_create_tenant_subscription(session, c.id, commit=False)
        tier_counts[plan.code] = tier_counts.get(plan.code, 0) + 1
        if sub.status == "ACTIVE":
            active_paid_count += 1
            mrr_inr += plan.price_inr_monthly
        elif sub.status == "TRIAL":
            trial_count += 1
        elif sub.status == "SUSPENDED":
            suspended_count += 1

        tenant_rows.append(
            {
                "college_id": c.id,
                "college_name": c.name,
                "college_code": c.code,
                "plan_id": plan.id,
                "plan_code": plan.code,
                "plan_name": plan.name,
                "price_inr_monthly": plan.price_inr_monthly,
                "status": sub.status,
                "billing_cycle": sub.billing_cycle,
                "trial_days_left": compute_trial_days_left(sub),
            }
        )

    await session.commit()

    invoices = (
        await session.execute(
            select(SubscriptionInvoice).order_by(SubscriptionInvoice.id.desc()).limit(50)
        )
    ).scalars().all()
    col_map = {c.id: c.name for c in colleges}
    recent_invoices = [
        serialize_invoice(
            inv,
            plan_name=plan_map[inv.plan_id].name if inv.plan_id in plan_map else None,
            college_name=col_map.get(inv.college_id),
        )
        for inv in invoices
    ]
    unpaid_statuses = {"UNPAID", "PENDING", "OVERDUE"}
    paid_total_inr = sum(i.total_inr for i in invoices if i.status == "PAID")
    unpaid_total_inr = sum(i.total_inr for i in invoices if i.status in unpaid_statuses)
    unpaid_invoices_count = sum(1 for i in invoices if i.status in unpaid_statuses)

    tier_distribution = [
        {
            "plan_id": p.id,
            "code": p.code,
            "name": p.name,
            "count": tier_counts.get(p.code, 0),
            "price_inr_monthly": p.price_inr_monthly,
        }
        for p in plans
    ]

    return {
        "total_tenants": len(colleges),
        "active_paid_count": active_paid_count,
        "trial_count": trial_count,
        "suspended_count": suspended_count,
        "mrr_inr": mrr_inr,
        "arr_inr": mrr_inr * 12,
        "collected_revenue_inr": paid_total_inr,
        "unpaid_amount_inr": unpaid_total_inr,
        "unpaid_invoices_count": unpaid_invoices_count,
        "plans": [serialize_plan(p) for p in plans],
        "tier_distribution": tier_distribution,
        "tenants": tenant_rows,
        "recent_invoices": recent_invoices,
    }


@router.patch("/tenants/{college_id}/subscription")
async def admin_update_tenant_subscription(
    college_id: int,
    body: TenantSubscriptionPatchIn,
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_super_admin),
) -> dict:
    """Super Admin control to change a tenant's SaaS tier, status, or trial window."""
    college = await session.get(College, college_id)
    if college is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")

    sub, plan = await get_or_create_tenant_subscription(session, college_id, commit=False)

    if body.plan_code:
        plan = await resolve_plan_by_key(session, body.plan_code)
        sub.plan_id = plan.id
    if body.status:
        norm_status = body.status.strip().upper()
        if norm_status not in {"TRIAL", "ACTIVE", "SUSPENDED", "CANCELLED"}:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid subscription status")
        sub.status = norm_status
    if body.billing_cycle and body.billing_cycle.upper() in {"MONTHLY", "ANNUAL"}:
        sub.billing_cycle = body.billing_cycle.upper()
    if body.extend_trial_days:
        sub.trial_ends_at = datetime.now(timezone.utc) + timedelta(days=body.extend_trial_days)

    inv_data = None
    if body.generate_invoice:
        inv = await create_subscription_invoice(
            session,
            college_id=college_id,
            plan=plan,
            billing_cycle=sub.billing_cycle,
            status_val="PAID" if sub.status == "ACTIVE" else "PENDING",
            payment_method="ADMIN_PROVISIONED",
        )
        inv_data = serialize_invoice(inv, plan_name=plan.name, college_name=college.name)

    await record_audit_log(
        session,
        action="TENANT_SUBSCRIPTION_UPDATED",
        entity_type="subscription",
        entity_id=college_id,
        college_id=college_id,
        severity="INFO",
        details=f"plan={plan.code}, status={sub.status}",
    )
    await session.commit()
    await session.refresh(sub)
    return {
        "college_id": college_id,
        "plan_id": plan.id,
        "plan_code": plan.code,
        "plan_name": plan.name,
        "status": sub.status,
        "billing_cycle": sub.billing_cycle,
        "trial_days_left": compute_trial_days_left(sub),
        "invoice": inv_data,
    }


@router.get("/my-subscription")
async def get_my_subscription(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_billing_admin),
) -> dict:
    """Return the signed-in college IQAC admin's active plan, trial countdown, quota usage, and invoices."""
    sub, plan = await get_or_create_tenant_subscription(session, tenant_id)
    usage = await get_tenant_usage_counts(session, tenant_id)
    plans = await seed_default_plans(session)
    plan_map = {p.id: p for p in plans}
    college = await session.get(College, tenant_id)

    invoices = (
        await session.execute(
            select(SubscriptionInvoice)
            .where(SubscriptionInvoice.college_id == tenant_id)
            .order_by(SubscriptionInvoice.id.desc())
            .limit(50)
        )
    ).scalars().all()
    unpaid_statuses = {"UNPAID", "PENDING", "OVERDUE"}
    paid_invoices = [inv for inv in invoices if inv.status == "PAID"]
    unpaid_invoices = [inv for inv in invoices if inv.status in unpaid_statuses]

    return {
        "college_id": tenant_id,
        "college_name": college.name if college else None,
        "status": sub.status,
        "billing_cycle": sub.billing_cycle,
        "trial_ends_at": sub.trial_ends_at.isoformat() if sub.trial_ends_at else None,
        "current_period_end": sub.current_period_end.isoformat() if sub.current_period_end else None,
        "trial_days_left": compute_trial_days_left(sub),
        "plan": serialize_plan(plan),
        "usage": {
            **usage,
            "max_students": plan.max_students,
            "max_departments": plan.max_departments,
        },
        "billing_summary": {
            "paid_count": len(paid_invoices),
            "unpaid_count": len(unpaid_invoices),
            "paid_total_inr": sum(i.total_inr for i in paid_invoices),
            "unpaid_total_inr": sum(i.total_inr for i in unpaid_invoices),
        },
        "available_plans": [serialize_plan(p) for p in plans if p.is_active],
        "invoices": [
            serialize_invoice(
                inv,
                plan_name=plan_map[inv.plan_id].name if inv.plan_id in plan_map else None,
                college_name=college.name if college else None,
            )
            for inv in invoices
        ],
    }


@router.post("/my-subscription/checkout")
async def checkout_subscription(
    body: SelfCheckoutIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_billing_admin),
) -> dict:
    """Activate/upgrade subscription immediately (PAID) or issue an UNPAID proforma invoice."""
    plan = await resolve_plan_by_key(session, body.plan_code)
    sub, _ = await get_or_create_tenant_subscription(session, tenant_id, commit=False)

    cycle = body.billing_cycle.upper() if body.billing_cycle.upper() in {"MONTHLY", "ANNUAL"} else "MONTHLY"
    days = 365 if cycle == "ANNUAL" else 30
    now = datetime.now(timezone.utc)

    sub.plan_id = plan.id
    sub.billing_cycle = cycle
    if body.mark_paid:
        sub.status = "ACTIVE"
        sub.current_period_end = now + timedelta(days=days)
        sub.payment_gateway_ref = f"pay_cp_{secrets.token_hex(6)}"
    invoice_status = "PAID" if body.mark_paid else "UNPAID"

    college = await session.get(College, tenant_id)
    inv = await create_subscription_invoice(
        session,
        college_id=tenant_id,
        plan=plan,
        billing_cycle=cycle,
        status_val=invoice_status,
        payment_method=body.payment_method,
        notes=f"{'Paid & Activated' if body.mark_paid else 'Proforma Invoice (Payment Pending)'}: {plan.name} ({cycle})",
    )
    await record_audit_log(
        session,
        action="SUBSCRIPTION_CHECKOUT" if body.mark_paid else "INVOICE_GENERATED_UNPAID",
        entity_type="invoice",
        entity_id=inv.invoice_number,
        actor_user=user,
        college_id=tenant_id,
        severity="INFO",
        details=f"{invoice_status} {plan.name} ({cycle}) - INR {inv.total_inr}",
    )
    await send_notification(
        session,
        recipient=college.name if college else f"Tenant #{tenant_id}",
        subject=f"Invoice {inv.invoice_number} ({invoice_status}): {plan.name}",
        body=f"Invoice {inv.invoice_number} for INR {inv.total_inr} ({cycle}) status is {invoice_status}.",
        college_id=tenant_id,
        channel="SYSTEM",
    )
    await session.commit()
    await session.refresh(sub)

    return {
        "status": sub.status,
        "billing_cycle": sub.billing_cycle,
        "payment_gateway_ref": sub.payment_gateway_ref,
        "plan": serialize_plan(plan),
        "invoice": serialize_invoice(inv, plan_name=plan.name, college_name=college.name if college else None),
    }


@router.post("/my-subscription/invoices/{invoice_id}/pay")
async def pay_my_invoice(
    invoice_id: int,
    payment_method: str = "ONLINE_CHECKOUT",
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_billing_admin),
) -> dict:
    """Pay an unpaid/pending tenant invoice and activate the associated subscription."""
    inv = await session.get(SubscriptionInvoice, invoice_id)
    if inv is None or inv.college_id != tenant_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found")
    if inv.status == "PAID":
        raise HTTPException(status.HTTP_409_CONFLICT, "Invoice is already paid")

    inv.status = "PAID"
    inv.payment_method = payment_method[:40]
    inv.notes = f"Paid online by {user.email}"

    sub, plan = await get_or_create_tenant_subscription(session, tenant_id, commit=False)
    assigned_plan = await session.get(SubscriptionPlan, inv.plan_id) or plan
    days = 365 if inv.billing_cycle == "ANNUAL" else 30
    sub.plan_id = assigned_plan.id
    sub.status = "ACTIVE"
    sub.billing_cycle = inv.billing_cycle
    sub.current_period_end = datetime.now(timezone.utc) + timedelta(days=days)
    sub.payment_gateway_ref = f"pay_cp_{secrets.token_hex(6)}"

    college = await session.get(College, tenant_id)
    await record_audit_log(
        session,
        action="INVOICE_PAID",
        entity_type="invoice",
        entity_id=inv.invoice_number,
        actor_user=user,
        college_id=tenant_id,
        severity="INFO",
        details=f"Settled {inv.invoice_number} (INR {inv.total_inr})",
    )
    await send_notification(
        session,
        recipient=user.email,
        subject=f"Payment Receipt: {inv.invoice_number}",
        body=f"Payment of INR {inv.total_inr} received for {assigned_plan.name}. Subscription is ACTIVE.",
        college_id=tenant_id,
        channel="EMAIL",
    )
    await session.commit()
    await session.refresh(inv)
    return {
        "subscription_status": sub.status,
        "invoice": serialize_invoice(
            inv, plan_name=assigned_plan.name, college_name=college.name if college else None
        ),
    }


@router.get("/invoices")
async def list_platform_invoices(
    status_filter: str | None = None,
    college_id: int | None = None,
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_super_admin),
) -> dict:
    """Super Admin ledger of all paid and unpaid/overdue SaaS invoices."""
    stmt = select(SubscriptionInvoice).order_by(SubscriptionInvoice.id.desc()).limit(200)
    if status_filter:
        norm = status_filter.strip().upper()
        if norm == "UNPAID":
            stmt = stmt.where(SubscriptionInvoice.status.in_(["UNPAID", "PENDING", "OVERDUE"]))
        else:
            stmt = stmt.where(SubscriptionInvoice.status == norm)
    if college_id is not None:
        stmt = stmt.where(SubscriptionInvoice.college_id == college_id)

    invoices = (await session.execute(stmt)).scalars().all()
    plans = await seed_default_plans(session)
    plan_map = {p.id: p.name for p in plans}
    colleges = (await session.execute(select(College))).scalars().all()
    col_map = {c.id: c.name for c in colleges}
    unpaid_statuses = {"UNPAID", "PENDING", "OVERDUE"}

    return {
        "paid_count": sum(1 for i in invoices if i.status == "PAID"),
        "unpaid_count": sum(1 for i in invoices if i.status in unpaid_statuses),
        "paid_total_inr": sum(i.total_inr for i in invoices if i.status == "PAID"),
        "unpaid_total_inr": sum(i.total_inr for i in invoices if i.status in unpaid_statuses),
        "invoices": [
            serialize_invoice(
                inv,
                plan_name=plan_map.get(inv.plan_id),
                college_name=col_map.get(inv.college_id),
            )
            for inv in invoices
        ],
    }


@router.post("/invoices", status_code=status.HTTP_201_CREATED)
async def create_platform_invoice(
    body: AdminInvoiceCreateIn,
    session: AsyncSession = Depends(get_session),
    admin: User = Depends(_super_admin),
) -> dict:
    """Super Admin issues a Paid or Unpaid/Pending GST invoice for a tenant college."""
    college = await session.get(College, body.college_id)
    if college is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")
    plan = await resolve_plan_by_key(session, body.plan_code)
    inv = await create_subscription_invoice(
        session,
        college_id=body.college_id,
        plan=plan,
        billing_cycle=body.billing_cycle,
        status_val=body.status,
        payment_method=body.payment_method,
        notes=body.notes,
    )
    if body.status == "PAID":
        sub, _ = await get_or_create_tenant_subscription(session, body.college_id, commit=False)
        sub.plan_id = plan.id
        sub.status = "ACTIVE"
        sub.billing_cycle = inv.billing_cycle
        days = 365 if inv.billing_cycle == "ANNUAL" else 30
        sub.current_period_end = datetime.now(timezone.utc) + timedelta(days=days)

    await record_audit_log(
        session,
        action="ADMIN_INVOICE_ISSUED",
        entity_type="invoice",
        entity_id=inv.invoice_number,
        actor_user=admin,
        college_id=body.college_id,
        severity="INFO",
        details=f"Issued {inv.status} invoice for {plan.name} (INR {inv.total_inr})",
    )
    await session.commit()
    await session.refresh(inv)
    return serialize_invoice(inv, plan_name=plan.name, college_name=college.name)


@router.patch("/invoices/{invoice_id}")
async def update_platform_invoice_status(
    invoice_id: int,
    body: AdminInvoicePatchIn,
    session: AsyncSession = Depends(get_session),
    admin: User = Depends(_super_admin),
) -> dict:
    """Super Admin marks an invoice PAID / UNPAID / OVERDUE / CANCELLED and syncs tenant subscription."""
    inv = await session.get(SubscriptionInvoice, invoice_id)
    if inv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found")

    inv.status = body.status
    if body.payment_method is not None:
        inv.payment_method = body.payment_method
    if body.notes is not None:
        inv.notes = body.notes

    college = await session.get(College, inv.college_id)
    plan = await session.get(SubscriptionPlan, inv.plan_id)

    if body.sync_subscription:
        sub, _ = await get_or_create_tenant_subscription(session, inv.college_id, commit=False)
        if body.status == "PAID":
            sub.status = "ACTIVE"
            if plan:
                sub.plan_id = plan.id
            days = 365 if inv.billing_cycle == "ANNUAL" else 30
            sub.current_period_end = datetime.now(timezone.utc) + timedelta(days=days)
        elif body.status == "OVERDUE":
            sub.status = "SUSPENDED"

    await record_audit_log(
        session,
        action="INVOICE_STATUS_UPDATED",
        entity_type="invoice",
        entity_id=inv.invoice_number,
        actor_user=admin,
        college_id=inv.college_id,
        severity="INFO",
        details=f"{inv.invoice_number} -> {inv.status}",
    )
    await session.commit()
    await session.refresh(inv)
    return serialize_invoice(
        inv,
        plan_name=plan.name if plan else None,
        college_name=college.name if college else None,
    )


class TestNotificationIn(BaseModel):
    recipient: str = Field(min_length=3, max_length=255)
    subject: str = Field(default="CampusPulse Notification Delivery Test", max_length=255)
    message: str = Field(
        default="This confirms your notification ledger and SMTP settings are wired cleanly.",
        max_length=2000,
    )


@router.get("/audit-logs")
async def list_platform_audit_logs(
    severity: str | None = None,
    college_id: int | None = None,
    limit: int = 100,
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_super_admin),
) -> list[dict]:
    """Super Admin live security & operational audit trail across all institutions."""
    stmt = select(AuditLog).order_by(AuditLog.id.desc()).limit(min(limit, 300))
    if severity:
        stmt = stmt.where(AuditLog.severity == severity.strip().upper())
    if college_id is not None:
        stmt = stmt.where(AuditLog.college_id == college_id)
    rows = (await session.execute(stmt)).scalars().all()
    colleges = (await session.execute(select(College))).scalars().all()
    col_map = {c.id: c.name for c in colleges}
    return [serialize_audit_log(r, college_name=col_map.get(r.college_id)) for r in rows]


@router.get("/tenant-audit-logs")
async def list_tenant_audit_logs(
    limit: int = 100,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_billing_admin),
) -> list[dict]:
    """College IQAC/Admin tenant-isolated audit trail."""
    stmt = (
        select(AuditLog)
        .where(AuditLog.college_id == tenant_id)
        .order_by(AuditLog.id.desc())
        .limit(min(limit, 200))
    )
    rows = (await session.execute(stmt)).scalars().all()
    college = await session.get(College, tenant_id)
    col_name = college.name if college else None
    return [serialize_audit_log(r, college_name=col_name) for r in rows]


@router.get("/notifications")
async def list_notification_logs(
    limit: int = 50,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_roles(Role.SUPER_ADMIN, Role.IQAC)),
) -> list[dict]:
    """List transactional notification delivery logs (all for Super Admin, scoped for IQAC)."""
    stmt = select(NotificationLog).order_by(NotificationLog.id.desc()).limit(min(limit, 200))
    if user.role != Role.SUPER_ADMIN and user.college_id is not None:
        stmt = stmt.where(NotificationLog.college_id == user.college_id)
    rows = (await session.execute(stmt)).scalars().all()
    colleges = (await session.execute(select(College))).scalars().all()
    col_map = {c.id: c.name for c in colleges}
    return [serialize_notification_log(r, college_name=col_map.get(r.college_id)) for r in rows]


@router.post("/notifications/test", status_code=status.HTTP_201_CREATED)
async def send_test_notification_route(
    body: TestNotificationIn,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_roles(Role.SUPER_ADMIN, Role.IQAC)),
) -> dict:
    """Dispatch a test email (if SMTP configured) or record a NotificationLog entry."""
    log = await send_notification(
        session,
        recipient=body.recipient,
        subject=body.subject,
        body=body.message,
        college_id=user.college_id,
        channel="EMAIL",
        commit=True,
    )
    return serialize_notification_log(log)


@router.get("/backups/status")
async def get_backup_status(
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_roles(Role.SUPER_ADMIN, Role.IQAC)),
) -> dict:
    """Return DB dialect, live record inventory, SMTP health, and backup automation status."""
    settings = get_settings()
    if user.role == Role.SUPER_ADMIN:
        students_cnt = (await session.execute(select(func.count(Student.id)))).scalar_one() or 0
        courses_cnt = (await session.execute(select(func.count(Course.id)))).scalar_one() or 0
        colleges_cnt = (await session.execute(select(func.count(College.id)))).scalar_one() or 0
        users_cnt = (await session.execute(select(func.count(User.id)))).scalar_one() or 0
    else:
        tid = user.college_id
        students_cnt = (await session.execute(select(func.count(Student.id)).where(Student.tenant_id == tid))).scalar_one() or 0
        courses_cnt = (await session.execute(select(func.count(Course.id)).where(Course.tenant_id == tid))).scalar_one() or 0
        colleges_cnt = 1 if tid else 0
        users_cnt = (await session.execute(select(func.count(User.id)).where(User.college_id == tid))).scalar_one() or 0

    audit_cnt = (await session.execute(select(func.count(AuditLog.id)))).scalar_one() or 0
    return {
        "database_dialect": engine.dialect.name,
        "smtp_configured": bool(settings.smtp_host),
        "last_snapshot_supported": True,
        "backup_script": "backend/scripts/backup_postgres.sh",
        "counts": {
            "colleges": int(colleges_cnt),
            "users": int(users_cnt),
            "students": int(students_cnt),
            "courses": int(courses_cnt),
            "audit_logs": int(audit_cnt),
        },
    }


@router.post("/backups/export-json")
async def export_tenant_json_backup(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_billing_admin),
) -> Response:
    """Download a full tenant-isolated JSON disaster-recovery snapshot."""
    college = await session.get(College, tenant_id)
    depts = (await session.execute(select(Department).where(Department.tenant_id == tenant_id))).scalars().all()
    progs = (await session.execute(select(Program).where(Program.tenant_id == tenant_id))).scalars().all()
    regs = (await session.execute(select(Regulation).where(Regulation.tenant_id == tenant_id))).scalars().all()
    courses = (await session.execute(select(Course).where(Course.tenant_id == tenant_id))).scalars().all()
    students = (await session.execute(select(Student).where(Student.tenant_id == tenant_id))).scalars().all()
    enrollments = (await session.execute(select(Enrollment).where(Enrollment.tenant_id == tenant_id))).scalars().all()
    att_sessions_cnt = (
        await session.execute(select(func.count(AttendanceSession.id)).where(AttendanceSession.tenant_id == tenant_id))
    ).scalar_one() or 0

    payload = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "college": {
            "id": college.id if college else tenant_id,
            "name": college.name if college else None,
            "code": college.code if college else None,
        },
        "departments": [{"id": d.id, "code": d.code, "name": d.name} for d in depts],
        "programs": [{"id": p.id, "department_id": p.department_id, "name": p.name, "level": p.level} for p in progs],
        "regulations": [{"id": r.id, "program_id": r.program_id, "code": r.code, "year": r.year} for r in regs],
        "courses": [{"id": c.id, "code": c.code, "title": c.title, "semester": c.semester} for c in courses],
        "students": [{"id": s.id, "roll_no": s.roll_no, "name": s.name, "email": s.email} for s in students],
        "enrollments_count": len(enrollments),
        "attendance_sessions_count": int(att_sessions_cnt),
    }

    await record_audit_log(
        session,
        action="BACKUP_JSON_EXPORTED",
        entity_type="backup",
        actor_user=user,
        college_id=tenant_id,
        severity="INFO",
        details=f"students={len(students)}, courses={len(courses)}",
        commit=True,
    )

    code = (college.code if college else f"tenant_{tenant_id}").lower()
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="campuspulse-backup-{code}.json"'},
    )


@router.get("/onboarding-checklist")
async def get_onboarding_checklist(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(_any_tenant_user),
) -> dict:
    """Live database progress evaluation across the 6 core college onboarding milestones."""
    depts_cnt = (await session.execute(select(func.count(Department.id)).where(Department.tenant_id == tenant_id))).scalar_one() or 0
    progs_cnt = (await session.execute(select(func.count(Program.id)).where(Program.tenant_id == tenant_id))).scalar_one() or 0
    regs_cnt = (await session.execute(select(func.count(Regulation.id)).where(Regulation.tenant_id == tenant_id))).scalar_one() or 0
    courses_cnt = (await session.execute(select(func.count(Course.id)).where(Course.tenant_id == tenant_id))).scalar_one() or 0
    students_cnt = (await session.execute(select(func.count(Student.id)).where(Student.tenant_id == tenant_id))).scalar_one() or 0

    student_portal_ids = (
        select(UserRoleAssignment.user_id)
        .join(TenantRole, TenantRole.id == UserRoleAssignment.tenant_role_id)
        .where(UserRoleAssignment.tenant_id == tenant_id, TenantRole.portal_scope == "STUDENT")
    )
    student_logins_cnt = (
        await session.execute(select(func.count(User.id)).where(User.id.in_(student_portal_ids)))
    ).scalar_one() or 0
    faculty_cnt = (
        await session.execute(
            select(func.count(User.id)).where(
                User.college_id == tenant_id,
                User.is_active.is_(True),
                User.role.in_([Role.FACULTY, Role.HOD, Role.BOS]),
                User.id.notin_(student_portal_ids),
            )
        )
    ).scalar_one() or 0

    steps = [
        {"key": "departments", "label": "Create Academic Departments", "done": depts_cnt > 0, "count": int(depts_cnt), "href": "/org"},
        {"key": "programs_regulations", "label": "Configure Programs & Regulations", "done": progs_cnt > 0 and regs_cnt > 0, "count": int(progs_cnt), "href": "/org"},
        {"key": "courses", "label": "Define Courses & CO Syllabus", "done": courses_cnt > 0, "count": int(courses_cnt), "href": "/curriculum"},
        {"key": "faculty", "label": "Onboard Faculty & HOD Accounts", "done": faculty_cnt > 0, "count": int(faculty_cnt), "href": "/faculty"},
        {"key": "students", "label": "Enroll Student Roster", "done": students_cnt > 0, "count": int(students_cnt), "href": "/students"},
        {"key": "student_logins", "label": "Provision Student Portal Logins", "done": student_logins_cnt > 0, "count": int(student_logins_cnt), "href": "/students"},
    ]
    completed = sum(1 for s in steps if s["done"])
    total = len(steps)
    return {
        "steps": steps,
        "completed_count": completed,
        "total_count": total,
        "progress_pct": round((completed / total) * 100) if total else 100,
    }
