"""Fees & Finance Router (Multi-Tenant B2B SaaS).

Endpoints:
1. GET /finance/structures - List fee structures per program
2. POST /finance/structures - Create/update program fee structure with itemized fee heads
3. GET /finance/ledgers - List student fee ledgers with search and status filter
4. GET /finance/students/{student_id}/ledger - Student fee ledger and transaction history
5. POST /finance/payments - Record fee payment, update ledger, issue receipt
6. GET /finance/receipts/{receipt_no} - Printable receipt details with college branding
7. GET /finance/stats - Institutional collections and dues analytics
"""
from __future__ import annotations

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Program, Student, User
from app.models.finance import FeeItem, FeePayment, FeeStructure, StudentFeeLedger
from app.services.finance import (
    get_finance_statistics,
    get_or_create_student_ledger,
    get_receipt_details,
    record_fee_payment,
    upsert_fee_structure,
)
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(prefix="/finance", tags=["finance"])
_staff = require_roles(Role.IQAC, Role.HOD, perm="finance.payments.collect")
_admin = require_roles(Role.IQAC, perm="finance.structures.manage")


class FeeItemIn(BaseModel):
    head_name: str = Field(..., min_length=1, max_length=100)
    amount: float = Field(..., ge=0.0)


class FeeStructureIn(BaseModel):
    program_id: int
    academic_year: str = Field(..., description="e.g. '2026-2027'")
    quota: str = Field("Merit", description="'Merit', 'Management', 'Government'")
    items: list[FeeItemIn]


class PaymentRecordIn(BaseModel):
    student_id: int
    amount: float = Field(..., gt=0.0)
    payment_mode: str = Field("UPI", description="'UPI', 'CASH', 'CARD', 'NET_BANKING', 'CHEQUE'")
    transaction_ref: str | None = None
    notes: str | None = None
    academic_year: str = "2026-2027"


@router.get("/structures")
async def list_fee_structures(
    academic_year: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """List all program fee structures with itemized fee heads."""
    stmt = scoped(select(FeeStructure), FeeStructure, tenant_id)
    if academic_year:
        stmt = stmt.where(FeeStructure.academic_year == academic_year)

    structures = (await session.execute(stmt.order_by(FeeStructure.id.desc()))).scalars().all()
    results = []
    for s in structures:
        prog = (await session.execute(
            scoped(select(Program), Program, tenant_id).where(Program.id == s.program_id)
        )).scalar_one_or_none()
        results.append({
            "id": s.id,
            "program_id": s.program_id,
            "program_name": prog.name if prog else "—",
            "academic_year": s.academic_year,
            "quota": s.quota,
            "total_amount": s.total_amount,
            "items": [{"id": it.id, "head_name": it.head_name, "amount": it.amount} for it in s.items],
        })
    return results


@router.post("/structures", status_code=status.HTTP_201_CREATED)
async def create_fee_structure(
    body: FeeStructureIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_admin),
):
    """Build or update a program fee structure with custom fee heads (IQAC/Finance Admin)."""
    items_dict = [{"head_name": it.head_name, "amount": it.amount} for it in body.items]
    struct = await upsert_fee_structure(
        session=session,
        tenant_id=tenant_id,
        program_id=body.program_id,
        academic_year=body.academic_year,
        quota=body.quota,
        items=items_dict,
    )
    return {
        "id": struct.id,
        "program_id": struct.program_id,
        "academic_year": struct.academic_year,
        "quota": struct.quota,
        "total_amount": struct.total_amount,
        "items_count": len(struct.items),
    }


@router.get("/ledgers")
async def list_student_ledgers(
    academic_year: str = Query("2026-2027"),
    search: str | None = Query(None),
    status_filter: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """List student fee ledgers with balance status and payment summary."""
    stmt = scoped(select(StudentFeeLedger), StudentFeeLedger, tenant_id).where(
        StudentFeeLedger.academic_year == academic_year
    )
    if status_filter and status_filter.upper() != "ALL":
        stmt = stmt.where(StudentFeeLedger.status == status_filter.upper())

    ledgers = (await session.execute(stmt.order_by(StudentFeeLedger.balance.desc()))).scalars().all()
    results = []
    for l in ledgers:
        st = (await session.execute(
            scoped(select(Student), Student, tenant_id).where(Student.id == l.student_id)
        )).scalar_one_or_none()
        if not st:
            continue

        if search:
            query = search.strip().lower()
            if query not in st.roll_no.lower() and query not in st.name.lower():
                continue

        results.append({
            "id": l.id,
            "student_id": st.id,
            "roll_no": st.roll_no,
            "student_name": st.name,
            "email": st.email,
            "phone": st.phone,
            "academic_year": l.academic_year,
            "total_due": l.total_due,
            "total_paid": l.total_paid,
            "balance": l.balance,
            "status": l.status,
            "payments_count": len(l.payments),
        })
    return results


@router.get("/students/{student_id}/ledger")
async def get_student_fee_history(
    student_id: int,
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Get ledger and past receipt transactions for a student."""
    await require_owned(session, Student, student_id, tenant_id)
    ledger = await get_or_create_student_ledger(session, tenant_id, student_id, academic_year)

    payments = (await session.execute(
        scoped(select(FeePayment), FeePayment, tenant_id).where(FeePayment.ledger_id == ledger.id)
        .order_by(FeePayment.paid_at.desc())
    )).scalars().all()

    return {
        "ledger_id": ledger.id,
        "student_id": student_id,
        "academic_year": ledger.academic_year,
        "total_due": ledger.total_due,
        "total_paid": ledger.total_paid,
        "balance": ledger.balance,
        "status": ledger.status,
        "transactions": [
            {
                "id": p.id,
                "receipt_no": p.receipt_no,
                "amount_paid": p.amount_paid,
                "payment_mode": p.payment_mode,
                "transaction_ref": p.transaction_ref,
                "paid_at": p.paid_at.isoformat(),
                "notes": p.notes,
            }
            for p in payments
        ],
    }


@router.post("/payments", status_code=status.HTTP_201_CREATED)
async def collect_fee_payment(
    body: PaymentRecordIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Record student fee collection, auto-rebalance ledger, and issue official receipt."""
    await require_owned(session, Student, body.student_id, tenant_id)

    payment, ledger = await record_fee_payment(
        session=session,
        tenant_id=tenant_id,
        student_id=body.student_id,
        amount=body.amount,
        payment_mode=body.payment_mode,
        transaction_ref=body.transaction_ref,
        notes=body.notes,
        collector_id=user.id,
        academic_year=body.academic_year,
    )

    return {
        "status": "success",
        "receipt_no": payment.receipt_no,
        "amount_paid": payment.amount_paid,
        "payment_mode": payment.payment_mode,
        "paid_at": payment.paid_at.isoformat(),
        "ledger_balance": ledger.balance,
        "ledger_status": ledger.status,
    }


@router.get("/receipts/{receipt_no}")
async def get_receipt(
    receipt_no: str,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Fetch printable official receipt with college logo, letterhead, and details."""
    try:
        receipt = await get_receipt_details(session, tenant_id, receipt_no)
        return receipt
    except ValueError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(e))


@router.get("/stats")
async def get_finance_stats(
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Get institutional revenue and outstanding fees analytics."""
    stats = await get_finance_statistics(session, tenant_id, academic_year)
    return stats
