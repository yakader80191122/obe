"""Library Circulation, Quota & Fine Engine Service (Multi-Tenant B2B SaaS)."""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Student, User
from app.models.library import (
    LibraryBookCopy,
    LibraryCirculation,
    LibraryPolicy,
    LibraryReservation,
    LibraryTitle,
)
from app.services.institution import get_or_create_institution_config
from app.tenancy import require_owned, scoped


async def get_or_create_library_policy(session: AsyncSession, tenant_id: int) -> LibraryPolicy:
    """Fetch tenant library lending policy or initialize smart School/College defaults."""
    policy = (
        await session.execute(scoped(select(LibraryPolicy), LibraryPolicy, tenant_id))
    ).scalar_one_or_none()
    if policy is not None:
        return policy

    cfg = await get_or_create_institution_config(session, tenant_id)
    is_school = cfg.institution_type == "SCHOOL_K12"
    policy = LibraryPolicy(
        tenant_id=tenant_id,
        student_max_books=2 if is_school else 4,
        student_loan_days=7 if is_school else 14,
        faculty_max_books=8 if is_school else 10,
        faculty_loan_days=30,
        daily_fine_amount=1.0 if is_school else 2.0,
        allow_reservations=True,
    )
    session.add(policy)
    await session.commit()
    await session.refresh(policy)
    return policy


async def issue_book_copy(
    session: AsyncSession,
    tenant_id: int,
    accession_no: str,
    borrower_type: str,
    student_id: int | None,
    staff_user_id: int | None,
    issued_by_id: int,
    issue_date: date | None = None,
    remarks: str | None = None,
) -> LibraryCirculation:
    """Issue a physical accession copy to a Student or Staff user after enforcing all rules."""
    clean_acc = accession_no.strip().upper()
    copy = (
        await session.execute(
            scoped(select(LibraryBookCopy), LibraryBookCopy, tenant_id).where(
                LibraryBookCopy.accession_no == clean_acc
            )
        )
    ).scalar_one_or_none()
    if copy is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Copy accession '{clean_acc}' not found")

    if copy.status != "AVAILABLE":
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Copy '{clean_acc}' is currently {copy.status} and cannot be checked out.",
        )

    title_obj = await require_owned(session, LibraryTitle, copy.title_id, tenant_id)
    if title_obj.is_reference_only:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"'{title_obj.title}' is marked Reference-Only (in-library reading only).",
        )

    policy = await get_or_create_library_policy(session, tenant_id)
    b_type = borrower_type.strip().upper()

    if b_type == "STUDENT":
        if student_id is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "student_id is required for STUDENT borrower")
        await require_owned(session, Student, student_id, tenant_id)
        active_count = (
            await session.execute(
                scoped(select(func.count(LibraryCirculation.id)), LibraryCirculation, tenant_id).where(
                    LibraryCirculation.student_id == student_id,
                    LibraryCirculation.status == "ISSUED",
                )
            )
        ).scalar_one()
        if active_count >= policy.student_max_books:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Student borrowing quota reached ({active_count}/{policy.student_max_books} books).",
            )
        loan_days = policy.student_loan_days
        staff_user_id = None
    elif b_type == "STAFF":
        if staff_user_id is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "staff_user_id is required for STAFF borrower")
        staff_obj = (
            await session.execute(select(User).where(User.id == staff_user_id, User.college_id == tenant_id))
        ).scalar_one_or_none()
        if staff_obj is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Staff user not found in this institution")
        active_count = (
            await session.execute(
                scoped(select(func.count(LibraryCirculation.id)), LibraryCirculation, tenant_id).where(
                    LibraryCirculation.staff_user_id == staff_user_id,
                    LibraryCirculation.status == "ISSUED",
                )
            )
        ).scalar_one()
        if active_count >= policy.faculty_max_books:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Staff borrowing quota reached ({active_count}/{policy.faculty_max_books} books).",
            )
        loan_days = policy.faculty_loan_days
        student_id = None
    else:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "borrower_type must be STUDENT or STAFF")

    eff_date = issue_date or date.today()
    due_date = eff_date + timedelta(days=loan_days)

    circ = LibraryCirculation(
        tenant_id=tenant_id,
        copy_id=copy.id,
        title_id=title_obj.id,
        borrower_type=b_type,
        student_id=student_id,
        staff_user_id=staff_user_id,
        issued_by_id=issued_by_id,
        issued_at=eff_date,
        due_date=due_date,
        status="ISSUED",
        fine_amount=0.0,
        fine_paid=False,
        remarks=remarks,
    )
    copy.status = "ISSUED"
    session.add(circ)

    # Fulfill matching ACTIVE reservation by this borrower if present
    res_stmt = scoped(select(LibraryReservation), LibraryReservation, tenant_id).where(
        LibraryReservation.title_id == title_obj.id,
        LibraryReservation.status == "ACTIVE",
    )
    if student_id:
        res_stmt = res_stmt.where(LibraryReservation.student_id == student_id)
    else:
        res_stmt = res_stmt.where(LibraryReservation.staff_user_id == staff_user_id)
    active_res = (await session.execute(res_stmt)).scalars().first()
    if active_res is not None:
        active_res.status = "FULFILLED"

    await session.commit()
    await session.refresh(circ)
    return circ


async def return_book_copy(
    session: AsyncSession,
    tenant_id: int,
    circulation_id: int,
    return_date: date | None = None,
    fine_paid: bool = False,
    condition: str = "GOOD",
    mark_lost: bool = False,
    remarks: str | None = None,
) -> LibraryCirculation:
    """Process book return, compute exact overdue fine, and restore copy availability."""
    circ = await require_owned(session, LibraryCirculation, circulation_id, tenant_id)
    if circ.status != "ISSUED":
        raise HTTPException(status.HTTP_409_CONFLICT, f"Circulation #{circulation_id} is already {circ.status}")

    copy = await require_owned(session, LibraryBookCopy, circ.copy_id, tenant_id)
    policy = await get_or_create_library_policy(session, tenant_id)

    eff_return = return_date or date.today()
    overdue_days = max(0, (eff_return - circ.due_date).days)
    fine = round(overdue_days * policy.daily_fine_amount, 2)

    circ.returned_at = eff_return
    circ.fine_amount = fine
    circ.fine_paid = fine_paid if fine > 0 else True
    circ.status = "LOST" if mark_lost else "RETURNED"
    if remarks:
        circ.remarks = remarks

    clean_cond = condition.strip().upper()
    copy.condition = "LOST" if mark_lost else clean_cond
    copy.status = "LOST" if mark_lost else ("MAINTENANCE" if clean_cond == "DAMAGED" else "AVAILABLE")

    await session.commit()
    await session.refresh(circ)
    return circ


async def renew_book_circulation(
    session: AsyncSession,
    tenant_id: int,
    circulation_id: int,
) -> LibraryCirculation:
    """Renew an active checkout unless maxed out (2 renewals) or blocked by a reservation queue."""
    circ = await require_owned(session, LibraryCirculation, circulation_id, tenant_id)
    if circ.status != "ISSUED":
        raise HTTPException(status.HTTP_409_CONFLICT, "Only active ISSUED checkouts can be renewed")

    if circ.renew_count >= 2:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Maximum renewal limit (2) reached")

    other_hold = (
        await session.execute(
            scoped(select(func.count(LibraryReservation.id)), LibraryReservation, tenant_id).where(
                LibraryReservation.title_id == circ.title_id,
                LibraryReservation.status == "ACTIVE",
            )
        )
    ).scalar_one()
    if other_hold > 0:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Renewal blocked: another patron has an active reservation for this title.",
        )

    policy = await get_or_create_library_policy(session, tenant_id)
    ext_days = policy.faculty_loan_days if circ.borrower_type == "STAFF" else policy.student_loan_days
    circ.due_date = max(date.today(), circ.due_date) + timedelta(days=ext_days)
    circ.renew_count += 1
    await session.commit()
    await session.refresh(circ)
    return circ


async def get_library_analytics(session: AsyncSession, tenant_id: int) -> dict[str, Any]:
    """Compute institutional library inventory and circulation KPIs."""
    titles = (await session.execute(scoped(select(LibraryTitle), LibraryTitle, tenant_id))).scalars().all()
    copies = (await session.execute(scoped(select(LibraryBookCopy), LibraryBookCopy, tenant_id))).scalars().all()
    circs = (await session.execute(scoped(select(LibraryCirculation), LibraryCirculation, tenant_id))).scalars().all()
    active_holds = (
        await session.execute(
            scoped(select(func.count(LibraryReservation.id)), LibraryReservation, tenant_id).where(
                LibraryReservation.status == "ACTIVE"
            )
        )
    ).scalar_one()

    today = date.today()
    policy = await get_or_create_library_policy(session, tenant_id)
    active_issued = [c for c in circs if c.status == "ISSUED"]
    overdue = [c for c in active_issued if c.due_date < today]

    unpaid_fines = sum(c.fine_amount for c in circs if not c.fine_paid and c.fine_amount > 0)
    # Include accrued estimated fines on active overdue items
    accrued_overdue_fines = sum((today - c.due_date).days * policy.daily_fine_amount for c in overdue)

    category_breakdown: dict[str, int] = {}
    for t in titles:
        category_breakdown[t.category] = category_breakdown.get(t.category, 0) + 1

    return {
        "total_titles": len(titles),
        "total_copies": len(copies),
        "available_copies": sum(1 for c in copies if c.status == "AVAILABLE"),
        "issued_copies": len(active_issued),
        "overdue_count": len(overdue),
        "active_reservations": active_holds,
        "unpaid_fines_total": round(unpaid_fines, 2),
        "accrued_overdue_fines": round(accrued_overdue_fines, 2),
        "category_breakdown": category_breakdown,
    }
