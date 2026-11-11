"""Administration, Assets, Purchase Requisition State Machine & Compliance DMS Service."""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User
from app.models.administration import (
    AssetItem,
    InstitutionDocument,
    MemorandumOfUnderstanding,
    PurchaseRequisition,
    Vendor,
)
from app.tenancy import scoped, user_has_permission

ALLOWED_PR_TRANSITIONS: dict[str, set[str]] = {
    "DRAFT": {"HOD_APPROVED", "REJECTED"},
    "HOD_APPROVED": {"FINANCE_CLEARED", "REJECTED"},
    "FINANCE_CLEARED": {"PO_ISSUED", "REJECTED"},
    "PO_ISSUED": set(),
    "REJECTED": set(),
}


async def advance_purchase_requisition(
    session: AsyncSession,
    pr: PurchaseRequisition,
    next_status: str,
    user: User,
    po_number: str | None = None,
    remarks: str | None = None,
) -> PurchaseRequisition:
    nxt = next_status.upper().strip()
    allowed = ALLOWED_PR_TRANSITIONS.get(pr.status, set())
    if nxt not in allowed:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Cannot transition Purchase Requisition from {pr.status} to {nxt}",
        )

    if nxt == "HOD_APPROVED":
        if not user_has_permission(
            user, "administration.vendors.manage", "administration.dms.manage", "obe.academics.manage", "admin.purchase.approve"
        ):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Missing permission for HOD/Admin approval")
    elif nxt in ("FINANCE_CLEARED", "PO_ISSUED"):
        if not user_has_permission(
            user, "administration.vendors.manage", "finance.structures.manage", "finance.payments.collect", "admin.purchase.approve"
        ):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Missing Finance / Purchase permission for this step")
    elif nxt == "REJECTED":
        if not user_has_permission(
            user, "administration.vendors.manage", "finance.structures.manage", "administration.dms.manage", "admin.purchase.approve"
        ):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not authorized to reject requisition")

    pr.status = nxt
    pr.approved_by_id = user.id
    if nxt == "PO_ISSUED":
        pr.po_number = po_number or f"PO-{date.today().year}-{pr.id:04d}"
    if remarks is not None:
        pr.remarks = remarks

    await session.commit()
    await session.refresh(pr)
    return pr


async def get_administration_analytics(session: AsyncSession, tenant_id: int) -> dict[str, Any]:
    assets = (await session.execute(scoped(select(AssetItem), AssetItem, tenant_id))).scalars().all()
    vendors = (await session.execute(scoped(select(Vendor), Vendor, tenant_id))).scalars().all()
    prs = (await session.execute(scoped(select(PurchaseRequisition), PurchaseRequisition, tenant_id))).scalars().all()
    docs = (await session.execute(scoped(select(InstitutionDocument), InstitutionDocument, tenant_id))).scalars().all()
    mous = (
        await session.execute(scoped(select(MemorandumOfUnderstanding), MemorandumOfUnderstanding, tenant_id))
    ).scalars().all()

    soon_60 = date.today() + timedelta(days=60)
    expiring_assets = sum(
        1
        for a in assets
        if (a.warranty_expiry and a.warranty_expiry <= soon_60) or (a.amc_expiry and a.amc_expiry <= soon_60)
    )
    expiring_docs = sum(1 for d in docs if d.expiry_date and d.expiry_date <= soon_60)
    expiring_mous = sum(1 for m in mous if m.status == "ACTIVE" and m.valid_until and m.valid_until <= soon_60)

    return {
        "total_assets": len(assets),
        "total_asset_value": round(sum(a.purchase_value for a in assets), 2),
        "under_maintenance": sum(1 for a in assets if a.condition == "UNDER_MAINTENANCE"),
        "expiring_warranties_60d": expiring_assets,
        "approved_vendors": sum(1 for v in vendors if v.is_approved),
        "open_requisitions": sum(1 for p in prs if p.status in ("DRAFT", "HOD_APPROVED", "FINANCE_CLEARED")),
        "po_issued_count": sum(1 for p in prs if p.status == "PO_ISSUED"),
        "total_documents": len(docs),
        "expiring_documents_60d": expiring_docs,
        "active_mous": sum(1 for m in mous if m.status == "ACTIVE"),
        "expiring_mous_60d": expiring_mous,
    }

