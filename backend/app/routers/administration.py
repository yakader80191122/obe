"""Administration, Fixed Assets, Vendors, Purchase Requisitions & Compliance DMS Router.

Dynamic RBAC across Schools & Colleges:
- Analytics: GET /administration/analytics
- Fixed Assets & Maintenance: GET/POST/DELETE /administration/assets,
  POST /administration/assets/{id}/maintenance
- Vendors & Purchase Requisitions: GET/POST/DELETE /administration/vendors,
  GET/POST /administration/requisitions, POST /administration/requisitions/{id}/transition
- Institutional Compliance DMS & MoUs: GET/POST/DELETE /administration/documents,
  POST /administration/documents/upload, GET /administration/documents/{id}/file,
  GET/POST/DELETE /administration/mous
"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import Department, User
from app.models.administration import (
    AssetItem,
    AssetMaintenanceLog,
    InstitutionDocument,
    MemorandumOfUnderstanding,
    PurchaseRequisition,
    Vendor,
)
from app.services.administration import advance_purchase_requisition, get_administration_analytics
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped

router = APIRouter(prefix="/administration", tags=["administration"])

_ANY_ADMIN_READ = (
    "administration.assets.manage", "administration.vendors.manage", "administration.dms.manage",
    "admin.assets.manage", "admin.vendors.manage", "admin.purchase.approve", "admin.dms.manage", "admin.dms.view",
    "finance.structures.manage", "finance.payments.collect",
)
_MAX_DMS_BYTES = 10 * 1024 * 1024


class AssetIn(BaseModel):
    asset_tag: str = Field(..., min_length=2, max_length=50)
    name: str = Field(..., min_length=2, max_length=200)
    category: str = Field("IT")
    department_id: int | None = None
    location_room: str | None = None
    serial_no: str | None = None
    purchase_date: date | None = None
    purchase_value: float = Field(0.0, ge=0.0)
    warranty_expiry: date | None = None
    amc_expiry: date | None = None
    condition: str = Field("GOOD")


class MaintenanceLogIn(BaseModel):
    service_date: date | None = None
    service_type: str = Field("PREVENTIVE_AMC")
    vendor_name: str | None = None
    cost: float = Field(0.0, ge=0.0)
    remarks: str | None = None
    next_service_due: date | None = None
    new_condition: str | None = None


class VendorIn(BaseModel):
    vendor_code: str = Field(..., min_length=2, max_length=40)
    name: str = Field(..., min_length=2, max_length=180)
    category: str = Field("IT_HARDWARE")
    gstin: str | None = None
    contact_person: str | None = None
    phone: str | None = None
    email: str | None = None
    bank_account_info: str | None = None
    is_approved: bool = True


class RequisitionLineIn(BaseModel):
    item_name: str
    qty: int = Field(1, ge=1)
    unit_price: float = Field(..., ge=0.0)


class PurchaseRequisitionIn(BaseModel):
    department_id: int | None = None
    vendor_id: int | None = None
    title: str = Field(..., min_length=3, max_length=220)
    items: list[RequisitionLineIn] = Field(..., min_length=1)
    remarks: str | None = None


class RequisitionTransitionIn(BaseModel):
    next_status: str
    po_number: str | None = None
    remarks: str | None = None


class DocumentMetaIn(BaseModel):
    doc_code: str = Field(..., min_length=2, max_length=50)
    title: str = Field(..., min_length=2, max_length=220)
    category: str = Field("AFFILIATION_ORDER")
    issuing_authority: str | None = None
    version: str = Field("v1.0")
    issue_date: date | None = None
    expiry_date: date | None = None
    external_url: str | None = None
    remarks: str | None = None


class MouIn(BaseModel):
    partner_name: str = Field(..., min_length=2, max_length=200)
    partner_type: str = Field("INDUSTRY")
    purpose: str = Field(..., min_length=3, max_length=300)
    signed_date: date | None = None
    valid_until: date | None = None
    coordinator_name: str | None = None
    activities_summary: str | None = None
    status: str = Field("ACTIVE")


@router.get("/analytics")
async def get_administration_analytics_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_ANY_ADMIN_READ)),
) -> dict[str, Any]:
    return await get_administration_analytics(session, tenant_id)


# ---------------------------------------------------------------------------
# Fixed Assets & Maintenance Register
# ---------------------------------------------------------------------------
@router.get("/assets")
async def list_assets(
    category: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.assets.manage", "admin.assets.manage")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(AssetItem), AssetItem, tenant_id).order_by(AssetItem.asset_tag)
    if category:
        stmt = stmt.where(AssetItem.category == category.upper())
    rows = (await session.execute(stmt)).scalars().all()
    depts = {d.id: d.name for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()}
    soon_60 = date.today() + timedelta(days=60)

    return [
        {
            "id": a.id,
            "asset_tag": a.asset_tag,
            "name": a.name,
            "category": a.category,
            "department_id": a.department_id,
            "department_name": depts.get(a.department_id) if a.department_id else None,
            "location_room": a.location_room,
            "serial_no": a.serial_no,
            "purchase_date": a.purchase_date.isoformat() if a.purchase_date else None,
            "purchase_value": a.purchase_value,
            "warranty_expiry": a.warranty_expiry.isoformat() if a.warranty_expiry else None,
            "amc_expiry": a.amc_expiry.isoformat() if a.amc_expiry else None,
            "expiry_alert": bool(
                (a.warranty_expiry and a.warranty_expiry <= soon_60) or (a.amc_expiry and a.amc_expiry <= soon_60)
            ),
            "condition": a.condition,
            "maintenance_logs": [
                {
                    "id": m.id,
                    "service_date": m.service_date.isoformat(),
                    "service_type": m.service_type,
                    "vendor_name": m.vendor_name,
                    "cost": m.cost,
                    "remarks": m.remarks,
                }
                for m in (a.maintenance_logs or [])
            ],
        }
        for a in rows
    ]


@router.post("/assets", status_code=status.HTTP_201_CREATED)
async def create_asset(
    body: AssetIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.assets.manage", "admin.assets.manage")),
) -> dict[str, Any]:
    tag = body.asset_tag.strip().upper()
    dup = (
        await session.execute(scoped(select(AssetItem), AssetItem, tenant_id).where(AssetItem.asset_tag == tag))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Asset tag {tag} already exists")
    if body.department_id is not None:
        await require_owned(session, Department, body.department_id, tenant_id)

    a = AssetItem(
        tenant_id=tenant_id,
        asset_tag=tag,
        name=body.name.strip(),
        category=body.category.upper(),
        department_id=body.department_id,
        location_room=body.location_room,
        serial_no=body.serial_no,
        purchase_date=body.purchase_date,
        purchase_value=body.purchase_value,
        warranty_expiry=body.warranty_expiry,
        amc_expiry=body.amc_expiry,
        condition=body.condition.upper(),
    )
    session.add(a)
    await session.commit()
    await session.refresh(a)
    return {"id": a.id, "asset_tag": a.asset_tag, "name": a.name}


@router.post("/assets/{asset_id}/maintenance", status_code=status.HTTP_201_CREATED)
async def log_asset_maintenance(
    asset_id: int,
    body: MaintenanceLogIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.assets.manage", "admin.assets.manage")),
) -> dict[str, Any]:
    asset = await require_owned(session, AssetItem, asset_id, tenant_id)
    log = AssetMaintenanceLog(
        tenant_id=tenant_id,
        asset_id=asset.id,
        service_date=body.service_date or date.today(),
        service_type=body.service_type.upper(),
        vendor_name=body.vendor_name,
        cost=body.cost,
        remarks=body.remarks,
        next_service_due=body.next_service_due,
    )
    if body.new_condition:
        asset.condition = body.new_condition.upper()
    session.add(log)
    await session.commit()
    await session.refresh(log)
    return {"id": log.id, "asset_id": asset.id, "condition": asset.condition}


@router.delete("/assets/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_asset(
    asset_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.assets.manage", "admin.assets.manage")),
) -> None:
    asset = await require_owned(session, AssetItem, asset_id, tenant_id)
    await session.delete(asset)
    await session.commit()


# ---------------------------------------------------------------------------
# Vendors & Purchase Requisition Workflow
# ---------------------------------------------------------------------------
@router.get("/vendors")
async def list_vendors(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(
        require_permission("administration.vendors.manage", "admin.vendors.manage", "finance.structures.manage")
    ),
) -> list[dict[str, Any]]:
    rows = (await session.execute(scoped(select(Vendor), Vendor, tenant_id).order_by(Vendor.name))).scalars().all()
    return [
        {
            "id": v.id,
            "vendor_code": v.vendor_code,
            "name": v.name,
            "category": v.category,
            "gstin": v.gstin,
            "contact_person": v.contact_person,
            "phone": v.phone,
            "email": v.email,
            "bank_account_info": v.bank_account_info,
            "is_approved": v.is_approved,
        }
        for v in rows
    ]


@router.post("/vendors", status_code=status.HTTP_201_CREATED)
async def create_vendor(
    body: VendorIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.vendors.manage", "admin.vendors.manage")),
) -> dict[str, Any]:
    code = body.vendor_code.strip().upper()
    dup = (
        await session.execute(scoped(select(Vendor), Vendor, tenant_id).where(Vendor.vendor_code == code))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Vendor code {code} already exists")

    v = Vendor(
        tenant_id=tenant_id,
        vendor_code=code,
        name=body.name.strip(),
        category=body.category.upper(),
        gstin=body.gstin,
        contact_person=body.contact_person,
        phone=body.phone,
        email=body.email,
        bank_account_info=body.bank_account_info,
        is_approved=body.is_approved,
    )
    session.add(v)
    await session.commit()
    await session.refresh(v)
    return {"id": v.id, "vendor_code": v.vendor_code, "name": v.name}


@router.delete("/vendors/{vendor_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_vendor(
    vendor_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.vendors.manage", "admin.vendors.manage")),
) -> None:
    v = await require_owned(session, Vendor, vendor_id, tenant_id)
    await session.delete(v)
    await session.commit()


@router.get("/requisitions")
async def list_requisitions(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(
        require_permission(
            "administration.vendors.manage", "administration.dms.manage",
            "finance.structures.manage", "finance.payments.collect", "admin.purchase.approve",
        )
    ),
) -> list[dict[str, Any]]:
    rows = (
        await session.execute(scoped(select(PurchaseRequisition), PurchaseRequisition, tenant_id).order_by(PurchaseRequisition.id.desc()))
    ).scalars().all()
    vendors = {v.id: v.name for v in (await session.execute(scoped(select(Vendor), Vendor, tenant_id))).scalars().all()}
    depts = {d.id: d.name for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()}
    return [
        {
            "id": p.id,
            "req_no": p.req_no,
            "department_id": p.department_id,
            "department_name": depts.get(p.department_id) if p.department_id else None,
            "vendor_id": p.vendor_id,
            "vendor_name": vendors.get(p.vendor_id) if p.vendor_id else None,
            "title": p.title,
            "items": p.items_json,
            "total_estimated_amount": p.total_estimated_amount,
            "status": p.status,
            "po_number": p.po_number,
            "remarks": p.remarks,
        }
        for p in rows
    ]


@router.post("/requisitions", status_code=status.HTTP_201_CREATED)
async def create_purchase_requisition(
    body: PurchaseRequisitionIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(
        require_permission("administration.vendors.manage", "administration.dms.manage", "obe.academics.manage")
    ),
) -> dict[str, Any]:
    if body.department_id is not None:
        await require_owned(session, Department, body.department_id, tenant_id)
    if body.vendor_id is not None:
        await require_owned(session, Vendor, body.vendor_id, tenant_id)

    max_id = (
        await session.execute(scoped(select(func.max(PurchaseRequisition.id)), PurchaseRequisition, tenant_id))
    ).scalar_one() or 0
    req_no = f"PR-{date.today().year}-{max_id + 1:04d}"

    items_out = []
    total = 0.0
    for it in body.items:
        sub = round(it.qty * it.unit_price, 2)
        total += sub
        items_out.append({"item_name": it.item_name, "qty": it.qty, "unit_price": it.unit_price, "subtotal": sub})

    pr = PurchaseRequisition(
        tenant_id=tenant_id,
        req_no=req_no,
        department_id=body.department_id,
        vendor_id=body.vendor_id,
        requested_by_user_id=user.id,
        title=body.title.strip(),
        items_json=items_out,
        total_estimated_amount=round(total, 2),
        status="DRAFT",
        remarks=body.remarks,
    )
    session.add(pr)
    await session.commit()
    await session.refresh(pr)
    return {
        "id": pr.id,
        "req_no": pr.req_no,
        "status": pr.status,
        "total_estimated_amount": pr.total_estimated_amount,
    }


@router.post("/requisitions/{pr_id}/transition")
async def transition_requisition_endpoint(
    pr_id: int,
    body: RequisitionTransitionIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(
        require_permission(
            "administration.vendors.manage", "administration.dms.manage",
            "finance.structures.manage", "finance.payments.collect", "admin.purchase.approve", "obe.academics.manage",
        )
    ),
) -> dict[str, Any]:
    pr = await require_owned(session, PurchaseRequisition, pr_id, tenant_id)
    updated = await advance_purchase_requisition(session, pr, body.next_status, user, body.po_number, body.remarks)
    return {"id": updated.id, "req_no": updated.req_no, "status": updated.status, "po_number": updated.po_number}


# ---------------------------------------------------------------------------
# Institutional Compliance DMS & MoUs
# ---------------------------------------------------------------------------
@router.get("/documents")
async def list_dms_documents(
    category: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.dms.manage", "admin.dms.manage", "admin.dms.view")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(InstitutionDocument), InstitutionDocument, tenant_id).order_by(InstitutionDocument.id.desc())
    if category:
        stmt = stmt.where(InstitutionDocument.category == category.upper())
    rows = (await session.execute(stmt)).scalars().all()
    soon_60 = date.today() + timedelta(days=60)
    return [
        {
            "id": d.id,
            "doc_code": d.doc_code,
            "title": d.title,
            "category": d.category,
            "issuing_authority": d.issuing_authority,
            "version": d.version,
            "issue_date": d.issue_date.isoformat() if d.issue_date else None,
            "expiry_date": d.expiry_date.isoformat() if d.expiry_date else None,
            "expiry_alert_60d": bool(d.expiry_date and d.expiry_date <= soon_60),
            "external_url": d.external_url,
            "has_file": d.file_blob is not None,
            "file_name": d.file_name,
            "remarks": d.remarks,
        }
        for d in rows
    ]


@router.post("/documents", status_code=status.HTTP_201_CREATED)
async def create_dms_document_meta(
    body: DocumentMetaIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("administration.dms.manage", "admin.dms.manage")),
) -> dict[str, Any]:
    doc = InstitutionDocument(
        tenant_id=tenant_id,
        doc_code=body.doc_code.strip().upper(),
        title=body.title.strip(),
        category=body.category.upper(),
        issuing_authority=body.issuing_authority,
        version=body.version,
        issue_date=body.issue_date,
        expiry_date=body.expiry_date,
        external_url=body.external_url,
        uploaded_by_id=user.id,
        remarks=body.remarks,
    )
    session.add(doc)
    await session.commit()
    await session.refresh(doc)
    return {"id": doc.id, "doc_code": doc.doc_code, "title": doc.title}


@router.post("/documents/upload", status_code=status.HTTP_201_CREATED)
async def upload_dms_document_file(
    doc_code: str = Form(...),
    title: str = Form(...),
    category: str = Form("AFFILIATION_ORDER"),
    issuing_authority: str | None = Form(default=None),
    version: str = Form("v1.0"),
    expiry_date: date | None = Form(default=None),
    remarks: str | None = Form(default=None),
    file: UploadFile = File(...),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("administration.dms.manage", "admin.dms.manage")),
) -> dict[str, Any]:
    raw = await file.read()
    if len(raw) == 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Uploaded file is empty")
    if len(raw) > _MAX_DMS_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "File exceeds 10 MB limit")

    doc = InstitutionDocument(
        tenant_id=tenant_id,
        doc_code=doc_code.strip().upper(),
        title=title.strip(),
        category=category.upper(),
        issuing_authority=issuing_authority,
        version=version,
        expiry_date=expiry_date,
        file_name=file.filename or "compliance.pdf",
        mime_type=file.content_type or "application/pdf",
        file_size=len(raw),
        file_blob=raw,
        uploaded_by_id=user.id,
        remarks=remarks,
    )
    session.add(doc)
    await session.commit()
    await session.refresh(doc)
    return {"id": doc.id, "doc_code": doc.doc_code, "file_name": doc.file_name}


@router.get("/documents/{doc_id}/file")
async def download_dms_document_file(
    doc_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.dms.manage", "admin.dms.manage", "admin.dms.view")),
) -> Response:
    doc = await require_owned(session, InstitutionDocument, doc_id, tenant_id)
    if not doc.file_blob:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No binary file stored for this DMS record")
    return Response(
        content=doc.file_blob,
        media_type=doc.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{doc.file_name or doc.doc_code}"'},
    )


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_dms_document(
    doc_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.dms.manage", "admin.dms.manage")),
) -> None:
    doc = await require_owned(session, InstitutionDocument, doc_id, tenant_id)
    await session.delete(doc)
    await session.commit()


@router.get("/mous")
async def list_mous(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.dms.manage", "admin.dms.manage", "admin.dms.view")),
) -> list[dict[str, Any]]:
    rows = (
        await session.execute(
            scoped(select(MemorandumOfUnderstanding), MemorandumOfUnderstanding, tenant_id)
            .order_by(MemorandumOfUnderstanding.id.desc())
        )
    ).scalars().all()
    soon_60 = date.today() + timedelta(days=60)
    return [
        {
            "id": m.id,
            "partner_name": m.partner_name,
            "partner_type": m.partner_type,
            "purpose": m.purpose,
            "signed_date": m.signed_date.isoformat() if m.signed_date else None,
            "valid_until": m.valid_until.isoformat() if m.valid_until else None,
            "expiry_alert_60d": bool(m.status == "ACTIVE" and m.valid_until and m.valid_until <= soon_60),
            "coordinator_name": m.coordinator_name,
            "activities_summary": m.activities_summary,
            "status": m.status,
        }
        for m in rows
    ]


@router.post("/mous", status_code=status.HTTP_201_CREATED)
async def create_mou(
    body: MouIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.dms.manage", "admin.dms.manage")),
) -> dict[str, Any]:
    m = MemorandumOfUnderstanding(
        tenant_id=tenant_id,
        partner_name=body.partner_name.strip(),
        partner_type=body.partner_type.upper(),
        purpose=body.purpose.strip(),
        signed_date=body.signed_date,
        valid_until=body.valid_until,
        coordinator_name=body.coordinator_name,
        activities_summary=body.activities_summary,
        status=body.status.upper(),
    )
    session.add(m)
    await session.commit()
    await session.refresh(m)
    return {"id": m.id, "partner_name": m.partner_name, "status": m.status}


@router.delete("/mous/{mou_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_mou(
    mou_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("administration.dms.manage", "admin.dms.manage")),
) -> None:
    m = await require_owned(session, MemorandumOfUnderstanding, mou_id, tenant_id)
    await session.delete(m)
    await session.commit()

