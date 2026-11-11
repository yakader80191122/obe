"""Fees & Finance Management Service (Multi-Tenant B2B SaaS).

Provides:
- Dynamic Fee Structure builder with customizable fee heads (Tuition, Lab, Exam).
- Automated Student Ledger balancing and payment tracking.
- Unique receipt generation with college branding and legal audit trail.
- Institutional collections and outstanding dues analytics.
"""
from __future__ import annotations

import uuid
from typing import Any
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import College, Program, Regulation, Student
from app.models.finance import FeeItem, FeePayment, FeeStructure, StudentFeeLedger
from app.tenancy import require_owned, scoped


async def upsert_fee_structure(
    session: AsyncSession,
    tenant_id: int,
    program_id: int,
    academic_year: str,
    quota: str = "Merit",
    items: list[dict[str, Any]] | None = None,
) -> FeeStructure:
    """Create or update a program fee structure with custom itemized fee heads."""
    await require_owned(session, Program, program_id, tenant_id)

    total_calc = sum(float(item["amount"]) for item in (items or []))

    # Check for existing structure
    existing = (await session.execute(
        scoped(select(FeeStructure), FeeStructure, tenant_id).where(
            FeeStructure.program_id == program_id,
            FeeStructure.academic_year == academic_year,
            FeeStructure.quota == quota,
        )
    )).scalar_one_or_none()

    if existing:
        structure = existing
        structure.total_amount = total_calc
    else:
        structure = FeeStructure(
            tenant_id=tenant_id,
            program_id=program_id,
            academic_year=academic_year,
            quota=quota,
            total_amount=total_calc,
        )
        session.add(structure)
        await session.flush()

    # Re-populate fee head items
    if items is not None:
        old_items = (await session.execute(
            scoped(select(FeeItem), FeeItem, tenant_id).where(FeeItem.fee_structure_id == structure.id)
        )).scalars().all()
        for it in old_items:
            await session.delete(it)
        await session.flush()

        for item_data in items:
            new_item = FeeItem(
                tenant_id=tenant_id,
                fee_structure_id=structure.id,
                head_name=item_data["head_name"].strip(),
                amount=float(item_data["amount"]),
            )
            session.add(new_item)

    await session.commit()
    await session.refresh(structure)
    return structure


async def get_or_create_student_ledger(
    session: AsyncSession,
    tenant_id: int,
    student_id: int,
    academic_year: str = "2026-2027",
) -> StudentFeeLedger:
    """Fetch or auto-create the student's fee ledger linked to their program structure."""
    st = await require_owned(session, Student, student_id, tenant_id)

    ledger = (await session.execute(
        scoped(select(StudentFeeLedger), StudentFeeLedger, tenant_id).where(
            StudentFeeLedger.student_id == student_id,
            StudentFeeLedger.academic_year == academic_year,
        )
    )).scalar_one_or_none()

    if ledger:
        return ledger

    # Determine default fee for student's program
    reg = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id).where(Regulation.id == st.regulation_id)
    )).scalar_one_or_none()

    program_fee = 0.0
    if reg:
        struct = (await session.execute(
            scoped(select(FeeStructure), FeeStructure, tenant_id).where(
                FeeStructure.program_id == reg.program_id,
                FeeStructure.academic_year == academic_year,
            )
        )).scalars().first()
        if struct:
            program_fee = struct.total_amount

    new_ledger = StudentFeeLedger(
        tenant_id=tenant_id,
        student_id=student_id,
        academic_year=academic_year,
        total_due=program_fee,
        total_paid=0.0,
        balance=program_fee,
        status="UNPAID" if program_fee > 0 else "PAID",
    )
    session.add(new_ledger)
    await session.commit()
    await session.refresh(new_ledger)
    return new_ledger


async def record_fee_payment(
    session: AsyncSession,
    tenant_id: int,
    student_id: int,
    amount: float,
    payment_mode: str = "UPI",
    transaction_ref: str | None = None,
    notes: str | None = None,
    collector_id: int | None = None,
    academic_year: str = "2026-2027",
) -> FeePayment:
    """Record a fee payment, auto-calculate new balance, and issue a unique receipt."""
    ledger = await get_or_create_student_ledger(session, tenant_id, student_id, academic_year)

    # Generate receipt serial: e.g. REC-2026-T1-A8F3
    rand_suffix = uuid.uuid4().hex[:6].upper()
    yr_prefix = academic_year.split("-")[0] if "-" in academic_year else academic_year
    receipt_no = f"REC-{yr_prefix}-T{tenant_id}-{rand_suffix}"

    payment = FeePayment(
        tenant_id=tenant_id,
        ledger_id=ledger.id,
        student_id=student_id,
        receipt_no=receipt_no,
        amount_paid=amount,
        payment_mode=payment_mode.upper(),
        transaction_ref=transaction_ref,
        notes=notes,
        collected_by_id=collector_id,
    )
    session.add(payment)

    # Update ledger
    ledger.total_paid += amount
    ledger.balance = max(0.0, ledger.total_due - ledger.total_paid)
    if ledger.balance <= 0:
        ledger.status = "PAID"
    elif ledger.total_paid > 0:
        ledger.status = "PARTIAL"
    else:
        ledger.status = "UNPAID"

    await session.commit()
    await session.refresh(payment)
    await session.refresh(ledger)
    return payment, ledger


async def get_receipt_details(session: AsyncSession, tenant_id: int, receipt_no: str) -> dict[str, Any]:
    """Retrieve complete receipt details with dynamic college branding for printing."""
    payment = (await session.execute(
        scoped(select(FeePayment), FeePayment, tenant_id).where(FeePayment.receipt_no == receipt_no)
    )).scalar_one_or_none()

    if not payment:
        raise ValueError(f"Receipt '{receipt_no}' not found")

    student = await require_owned(session, Student, payment.student_id, tenant_id)
    college = (await session.execute(select(College).where(College.id == tenant_id))).scalar_one_or_none()
    ledger = (await session.execute(select(StudentFeeLedger).where(StudentFeeLedger.id == payment.ledger_id))).scalar_one_or_none()

    # Get student's program and regulation
    reg = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id).where(Regulation.id == student.regulation_id)
    )).scalar_one_or_none()

    prog_title = "—"
    if reg:
        prog = (await session.execute(
            scoped(select(Program), Program, tenant_id).where(Program.id == reg.program_id)
        )).scalar_one_or_none()
        if prog:
            prog_title = f"{prog.degree or ''} {prog.name}".strip()

    return {
        "receipt_no": payment.receipt_no,
        "paid_at": payment.paid_at.isoformat(),
        "amount_paid": payment.amount_paid,
        "payment_mode": payment.payment_mode,
        "transaction_ref": payment.transaction_ref,
        "notes": payment.notes,
        "college": {
            "name": college.name if college else "College Portal",
            "code": college.code if college else "PORTAL",
            "logo_url": college.logo_url if college else None,
            "primary_color": college.primary_color if college else "#6366f1",
        },
        "student": {
            "id": student.id,
            "roll_no": student.roll_no,
            "name": student.name,
            "email": student.email,
            "phone": student.phone,
            "program": prog_title,
            "regulation": reg.code if reg else "—",
        },
        "ledger": {
            "academic_year": ledger.academic_year if ledger else "2026-2027",
            "total_due": ledger.total_due if ledger else 0.0,
            "total_paid": ledger.total_paid if ledger else 0.0,
            "balance": ledger.balance if ledger else 0.0,
            "status": ledger.status if ledger else "PAID",
        },
    }


async def get_finance_statistics(session: AsyncSession, tenant_id: int, academic_year: str = "2026-2027") -> dict[str, Any]:
    """Calculate institutional collection metrics and outstanding student fee dues."""
    total_collected = (await session.execute(
        select(func.sum(FeePayment.amount_paid)).where(FeePayment.tenant_id == tenant_id)
    )).scalar() or 0.0

    total_due = (await session.execute(
        select(func.sum(StudentFeeLedger.total_due)).where(
            StudentFeeLedger.tenant_id == tenant_id,
            StudentFeeLedger.academic_year == academic_year,
        )
    )).scalar() or 0.0

    total_outstanding = (await session.execute(
        select(func.sum(StudentFeeLedger.balance)).where(
            StudentFeeLedger.tenant_id == tenant_id,
            StudentFeeLedger.academic_year == academic_year,
        )
    )).scalar() or 0.0

    paid_count = (await session.execute(
        select(func.count(StudentFeeLedger.id)).where(
            StudentFeeLedger.tenant_id == tenant_id,
            StudentFeeLedger.academic_year == academic_year,
            StudentFeeLedger.status == "PAID",
        )
    )).scalar() or 0

    partial_count = (await session.execute(
        select(func.count(StudentFeeLedger.id)).where(
            StudentFeeLedger.tenant_id == tenant_id,
            StudentFeeLedger.academic_year == academic_year,
            StudentFeeLedger.status == "PARTIAL",
        )
    )).scalar() or 0

    unpaid_count = (await session.execute(
        select(func.count(StudentFeeLedger.id)).where(
            StudentFeeLedger.tenant_id == tenant_id,
            StudentFeeLedger.academic_year == academic_year,
            StudentFeeLedger.status == "UNPAID",
        )
    )).scalar() or 0

    # Payment mode breakdown
    mode_counts = (await session.execute(
        select(FeePayment.payment_mode, func.sum(FeePayment.amount_paid), func.count(FeePayment.id))
        .where(FeePayment.tenant_id == tenant_id)
        .group_by(FeePayment.payment_mode)
    )).all()

    by_mode = [
        {"mode": row[0], "total_amount": float(row[1] or 0), "count": row[2]}
        for row in mode_counts
    ]

    return {
        "academic_year": academic_year,
        "total_collected": round(float(total_collected), 2),
        "total_due": round(float(total_due), 2),
        "total_outstanding": round(float(total_outstanding), 2),
        "students_paid": paid_count,
        "students_partial": partial_count,
        "students_unpaid": unpaid_count,
        "by_payment_mode": by_mode,
    }
