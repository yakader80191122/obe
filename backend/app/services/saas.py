"""SaaS Subscription Plans, Tenant Quotas & Invoice Service."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import re
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import College, Department, Student, User
from app.models.saas import (
    AuditLog,
    NotificationLog,
    SubscriptionInvoice,
    SubscriptionPlan,
    TenantSubscription,
)

DEFAULT_SAAS_PLANS: list[dict[str, Any]] = [
    {
        "code": "starter",
        "name": "Starter Tier",
        "price_inr_monthly": 15000,
        "max_students": 500,
        "max_departments": 5,
        "department_limit_label": "Up to 5 Depts",
        "ai_remediation": False,
        "cqi_engine": False,
        "custom_export": False,
    },
    {
        "code": "growth",
        "name": "Growth Tier",
        "price_inr_monthly": 35000,
        "max_students": 2500,
        "max_departments": 20,
        "department_limit_label": "Up to 20 Depts",
        "ai_remediation": True,
        "cqi_engine": True,
        "custom_export": True,
    },
    {
        "code": "enterprise",
        "name": "Enterprise Tier",
        "price_inr_monthly": 75000,
        "max_students": 15000,
        "max_departments": 100,
        "department_limit_label": "Unlimited Depts",
        "ai_remediation": True,
        "cqi_engine": True,
        "custom_export": True,
    },
]


def slugify_plan_code(name_or_code: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", name_or_code.strip().lower()).strip("_")
    return slug[:40] or "custom_tier"


async def seed_default_plans(session: AsyncSession) -> list[SubscriptionPlan]:
    """Ensure baseline commercial SaaS plans exist in the database idempotently."""
    existing = (await session.execute(select(SubscriptionPlan))).scalars().all()
    existing_codes = {p.code.lower() for p in existing}

    created = False
    for spec in DEFAULT_SAAS_PLANS:
        if spec["code"] not in existing_codes:
            session.add(SubscriptionPlan(**spec, is_active=True))
            created = True

    if created:
        await session.commit()

    plans = (
        await session.execute(
            select(SubscriptionPlan).order_by(SubscriptionPlan.price_inr_monthly.asc(), SubscriptionPlan.id.asc())
        )
    ).scalars().all()
    return list(plans)


async def resolve_plan_by_key(session: AsyncSession, plan_key: str | None) -> SubscriptionPlan:
    """Resolve a plan by code or display name, falling back cleanly to Growth Tier."""
    plans = await seed_default_plans(session)
    if plan_key:
        norm = plan_key.strip().lower()
        for p in plans:
            if p.code.lower() == norm or p.name.lower() == norm:
                return p
        # Match partial tier keyword like 'starter tier' vs 'starter'
        for p in plans:
            if norm.startswith(p.code.lower()):
                return p
    for p in plans:
        if p.code == "growth":
            return p
    return plans[0]


async def get_or_create_tenant_subscription(
    session: AsyncSession,
    college_id: int,
    plan_key: str | None = None,
    status_val: str = "TRIAL",
    commit: bool = True,
) -> tuple[TenantSubscription, SubscriptionPlan]:
    """Fetch existing tenant subscription or bootstrap a 14-day trial on the requested plan."""
    plans = await seed_default_plans(session)
    plan_by_id = {p.id: p for p in plans}

    sub = (
        await session.execute(select(TenantSubscription).where(TenantSubscription.college_id == college_id))
    ).scalar_one_or_none()

    if sub is not None and sub.plan_id in plan_by_id:
        return sub, plan_by_id[sub.plan_id]

    plan = await resolve_plan_by_key(session, plan_key)
    now = datetime.now(timezone.utc)
    if sub is None:
        sub = TenantSubscription(
            college_id=college_id,
            plan_id=plan.id,
            status=status_val.upper(),
            billing_cycle="MONTHLY",
            trial_ends_at=now + timedelta(days=14) if status_val.upper() == "TRIAL" else None,
            current_period_end=now + timedelta(days=30),
        )
        session.add(sub)
    else:
        sub.plan_id = plan.id

    if commit:
        await session.commit()
        await session.refresh(sub)
    else:
        await session.flush()
    return sub, plan


async def create_subscription_invoice(
    session: AsyncSession,
    college_id: int,
    plan: SubscriptionPlan,
    billing_cycle: str = "MONTHLY",
    status_val: str = "PAID",
    payment_method: str = "ONLINE_CHECKOUT",
    notes: str | None = None,
) -> SubscriptionInvoice:
    """Create a numbered 18% GST commercial SaaS invoice record."""
    cycle = billing_cycle.upper() if billing_cycle.upper() in {"MONTHLY", "ANNUAL"} else "MONTHLY"
    subtotal = plan.price_inr_monthly * 10 if cycle == "ANNUAL" else plan.price_inr_monthly
    gst = round(subtotal * 0.18)
    total = subtotal + gst

    existing_count = (await session.execute(select(func.count(SubscriptionInvoice.id)))).scalar_one() or 0
    yr = datetime.now(timezone.utc).year
    inv_num = f"CP-INV-{yr}-{existing_count + 1:04d}"
    # Guard against manual deletion gaps
    while (
        await session.execute(select(SubscriptionInvoice.id).where(SubscriptionInvoice.invoice_number == inv_num))
    ).scalar_one_or_none() is not None:
        existing_count += 1
        inv_num = f"CP-INV-{yr}-{existing_count + 1:04d}"

    inv = SubscriptionInvoice(
        college_id=college_id,
        plan_id=plan.id,
        invoice_number=inv_num,
        billing_cycle=cycle,
        subtotal_inr=subtotal,
        gst_inr=gst,
        total_inr=total,
        status=status_val.upper(),
        payment_method=payment_method,
        notes=notes,
    )
    session.add(inv)
    await session.flush()
    return inv


async def get_tenant_usage_counts(session: AsyncSession, college_id: int) -> dict[str, int]:
    """Return live student and department counts for subscription quota display."""
    students_count = (
        await session.execute(select(func.count(Student.id)).where(Student.tenant_id == college_id))
    ).scalar_one() or 0
    departments_count = (
        await session.execute(select(func.count(Department.id)).where(Department.tenant_id == college_id))
    ).scalar_one() or 0
    return {
        "students_count": int(students_count),
        "departments_count": int(departments_count),
    }


def compute_trial_days_left(sub: TenantSubscription) -> int:
    if not sub.trial_ends_at:
        return 0
    end = sub.trial_ends_at
    if end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    delta = end - datetime.now(timezone.utc)
    return max(0, delta.days + (1 if delta.seconds > 0 and delta.days >= 0 else 0))


def serialize_plan(plan: SubscriptionPlan) -> dict[str, Any]:
    return {
        "id": plan.id,
        "code": plan.code,
        "name": plan.name,
        "price_inr_monthly": plan.price_inr_monthly,
        "max_students": plan.max_students,
        "max_departments": plan.max_departments,
        "department_limit_label": plan.department_limit_label,
        "ai_remediation": plan.ai_remediation,
        "cqi_engine": plan.cqi_engine,
        "custom_export": plan.custom_export,
        "is_active": plan.is_active,
    }


def serialize_invoice(inv: SubscriptionInvoice, plan_name: str | None = None, college_name: str | None = None) -> dict[str, Any]:
    return {
        "id": inv.id,
        "college_id": inv.college_id,
        "college_name": college_name,
        "plan_id": inv.plan_id,
        "plan_name": plan_name,
        "invoice_number": inv.invoice_number,
        "billing_cycle": inv.billing_cycle,
        "subtotal_inr": inv.subtotal_inr,
        "gst_inr": inv.gst_inr,
        "total_inr": inv.total_inr,
        "status": inv.status,
        "payment_method": inv.payment_method,
        "notes": inv.notes,
        "created_at": inv.created_at.isoformat() if inv.created_at else None,
    }


async def bootstrap_all_tenant_subscriptions(session: AsyncSession) -> None:
    """Ensure every College has a persisted TenantSubscription row."""
    await seed_default_plans(session)
    colleges = (await session.execute(select(College))).scalars().all()
    for c in colleges:
        await get_or_create_tenant_subscription(session, c.id, plan_key="growth", status_val="TRIAL", commit=False)
    await session.commit()


async def record_audit_log(
    session: AsyncSession,
    *,
    action: str,
    entity_type: str,
    actor_user: User | None = None,
    actor_email: str | None = None,
    college_id: int | None = None,
    entity_id: str | int | None = None,
    severity: str = "INFO",
    details: str | None = None,
    commit: bool = False,
) -> AuditLog:
    """Record a persistent security or governance audit event in PostgreSQL/SQLite."""
    entry = AuditLog(
        college_id=college_id if college_id is not None else (actor_user.college_id if actor_user else None),
        actor_user_id=actor_user.id if actor_user else None,
        actor_email=actor_email or (actor_user.email if actor_user else None),
        action=action[:100],
        entity_type=entity_type[:60],
        entity_id=str(entity_id)[:60] if entity_id is not None else None,
        severity=severity.upper()[:20],
        details=details,
    )
    session.add(entry)
    if commit:
        await session.commit()
    else:
        await session.flush()
    return entry


def serialize_audit_log(entry: AuditLog, college_name: str | None = None) -> dict[str, Any]:
    return {
        "id": entry.id,
        "college_id": entry.college_id,
        "college_name": college_name or ("Platform-Wide" if entry.college_id is None else f"Tenant #{entry.college_id}"),
        "actor_user_id": entry.actor_user_id,
        "actor_email": entry.actor_email or "system",
        "action": entry.action,
        "entity_type": entry.entity_type,
        "entity_id": entry.entity_id,
        "severity": entry.severity,
        "details": entry.details,
        "created_at": entry.created_at.isoformat() if entry.created_at else None,
    }


def serialize_notification_log(entry: NotificationLog, college_name: str | None = None) -> dict[str, Any]:
    return {
        "id": entry.id,
        "college_id": entry.college_id,
        "college_name": college_name,
        "channel": entry.channel,
        "recipient": entry.recipient,
        "subject": entry.subject,
        "body_preview": entry.body_preview,
        "delivery_status": entry.delivery_status,
        "provider_message": entry.provider_message,
        "created_at": entry.created_at.isoformat() if entry.created_at else None,
    }
