"""Library Management & Operations Router (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools & Colleges/Universities with Fine-Grained RBAC:
- Policy: GET/PUT /library/policy
- Catalog & Barcodes: GET/POST /library/titles, POST /library/titles/{id}/copies, DELETE
- Circulation Desk: GET /library/circulation, POST /library/circulation/issue,
  POST /library/circulation/{id}/return, POST /library/circulation/{id}/renew,
  PATCH /library/circulation/{id}/pay-fine
- Personal Patron Portal: GET /library/my-books (strictly scoped to logged-in Student/Faculty)
- Reservations: GET/POST /library/reservations, DELETE /library/reservations/{id}
- Analytics: GET /library/analytics
"""
from __future__ import annotations

from datetime import date
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import Student, User
from app.models.library import (
    LibraryBookCopy,
    LibraryCirculation,
    LibraryPolicy,
    LibraryReservation,
    LibraryTitle,
)
from app.services.library import (
    get_library_analytics,
    get_or_create_library_policy,
    issue_book_copy,
    renew_book_circulation,
    return_book_copy,
)
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped, user_has_permission

router = APIRouter(prefix="/library", tags=["library"])


class LibraryPolicyUpdateIn(BaseModel):
    student_max_books: int = Field(4, ge=1, le=30)
    student_loan_days: int = Field(14, ge=1, le=180)
    faculty_max_books: int = Field(10, ge=1, le=50)
    faculty_loan_days: int = Field(30, ge=1, le=365)
    daily_fine_amount: float = Field(2.0, ge=0.0, le=500.0)
    allow_reservations: bool = True


class LibraryTitleIn(BaseModel):
    isbn: str | None = None
    title: str = Field(..., min_length=1, max_length=255)
    author: str = Field(..., min_length=1, max_length=255)
    publisher: str | None = None
    edition: str | None = None
    publication_year: int | None = None
    category: str = Field("TEXTBOOK")
    department_or_subject: str | None = None
    call_number: str | None = None
    reading_level: str | None = None
    digital_url: str | None = None
    is_reference_only: bool = False
    initial_copies: int = Field(1, ge=0, le=100)
    accession_prefix: str = Field("ACC")
    shelf_location: str | None = None


class AddCopiesIn(BaseModel):
    count: int = Field(1, ge=1, le=100)
    accession_prefix: str = Field("ACC", min_length=1, max_length=20)
    shelf_location: str | None = None


class IssueBookIn(BaseModel):
    accession_no: str = Field(..., min_length=1, max_length=60)
    borrower_type: str = Field("STUDENT")  # STUDENT | STAFF
    student_id: int | None = None
    staff_user_id: int | None = None
    issue_date: date | None = None
    remarks: str | None = None


class ReturnBookIn(BaseModel):
    return_date: date | None = None
    fine_paid: bool = False
    condition: str = "GOOD"
    mark_lost: bool = False
    remarks: str | None = None


class ReservationIn(BaseModel):
    title_id: int
    student_id: int | None = None
    staff_user_id: int | None = None


def _serialize_title(t: LibraryTitle) -> dict[str, Any]:
    copies = list(t.copies or [])
    return {
        "id": t.id,
        "isbn": t.isbn,
        "title": t.title,
        "author": t.author,
        "publisher": t.publisher,
        "edition": t.edition,
        "publication_year": t.publication_year,
        "category": t.category,
        "department_or_subject": t.department_or_subject,
        "call_number": t.call_number,
        "reading_level": t.reading_level,
        "digital_url": t.digital_url,
        "is_reference_only": t.is_reference_only,
        "total_copies": len(copies),
        "available_copies": sum(1 for c in copies if c.status == "AVAILABLE"),
        "copies": [
            {
                "id": c.id,
                "accession_no": c.accession_no,
                "shelf_location": c.shelf_location,
                "condition": c.condition,
                "status": c.status,
            }
            for c in sorted(copies, key=lambda x: x.id)
        ],
    }


async def _enrich_circulations(
    session: AsyncSession, tenant_id: int, circs: list[LibraryCirculation]
) -> list[dict[str, Any]]:
    titles = {t.id: t for t in (await session.execute(scoped(select(LibraryTitle), LibraryTitle, tenant_id))).scalars().all()}
    copies = {c.id: c for c in (await session.execute(scoped(select(LibraryBookCopy), LibraryBookCopy, tenant_id))).scalars().all()}
    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    users = {u.id: u for u in (await session.execute(select(User).where(User.college_id == tenant_id))).scalars().all()}

    policy = await get_or_create_library_policy(session, tenant_id)
    today = date.today()

    out = []
    for c in circs:
        t = titles.get(c.title_id)
        cp = copies.get(c.copy_id)
        stu = students.get(c.student_id) if c.student_id else None
        stf = users.get(c.staff_user_id) if c.staff_user_id else None
        is_overdue = c.status == "ISSUED" and c.due_date < today
        est_fine = round((today - c.due_date).days * policy.daily_fine_amount, 2) if is_overdue else c.fine_amount

        out.append({
            "id": c.id,
            "copy_id": c.copy_id,
            "accession_no": cp.accession_no if cp else None,
            "title_id": c.title_id,
            "book_title": t.title if t else None,
            "author": t.author if t else None,
            "borrower_type": c.borrower_type,
            "student_id": c.student_id,
            "borrower_name": stu.name if stu else (stf.email if stf else "Unknown"),
            "borrower_code": stu.roll_no if stu else ("STAFF" if stf else None),
            "staff_user_id": c.staff_user_id,
            "issued_at": c.issued_at.isoformat(),
            "due_date": c.due_date.isoformat(),
            "returned_at": c.returned_at.isoformat() if c.returned_at else None,
            "renew_count": c.renew_count,
            "status": c.status,
            "is_overdue": is_overdue,
            "fine_amount": c.fine_amount if c.status != "ISSUED" else est_fine,
            "fine_paid": c.fine_paid,
            "remarks": c.remarks,
        })
    return out


# ==========================================
# 1. POLICY & ANALYTICS
# ==========================================
@router.get("/policy")
async def get_policy(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.view", "library.catalog.manage", "library.circulation.issue")),
):
    p = await get_or_create_library_policy(session, tenant_id)
    return {
        "student_max_books": p.student_max_books,
        "student_loan_days": p.student_loan_days,
        "faculty_max_books": p.faculty_max_books,
        "faculty_loan_days": p.faculty_loan_days,
        "daily_fine_amount": p.daily_fine_amount,
        "allow_reservations": p.allow_reservations,
    }


@router.put("/policy")
async def update_policy(
    body: LibraryPolicyUpdateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.catalog.manage")),
):
    p = await get_or_create_library_policy(session, tenant_id)
    p.student_max_books = body.student_max_books
    p.student_loan_days = body.student_loan_days
    p.faculty_max_books = body.faculty_max_books
    p.faculty_loan_days = body.faculty_loan_days
    p.daily_fine_amount = body.daily_fine_amount
    p.allow_reservations = body.allow_reservations
    await session.commit()
    await session.refresh(p)
    return {
        "student_max_books": p.student_max_books,
        "student_loan_days": p.student_loan_days,
        "faculty_max_books": p.faculty_max_books,
        "faculty_loan_days": p.faculty_loan_days,
        "daily_fine_amount": p.daily_fine_amount,
        "allow_reservations": p.allow_reservations,
    }


@router.get("/analytics")
async def get_analytics_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.view", "library.catalog.manage", "library.circulation.issue")),
):
    return await get_library_analytics(session, tenant_id)


# ==========================================
# 2. CATALOG & ACCESSION COPIES
# ==========================================
@router.get("/titles")
async def list_titles(
    search: str | None = Query(default=None),
    category: str | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.view", "library.catalog.manage", "library.circulation.issue")),
):
    stmt = scoped(select(LibraryTitle), LibraryTitle, tenant_id)
    if category:
        stmt = stmt.where(LibraryTitle.category == category.upper())
    rows = (await session.execute(stmt.order_by(LibraryTitle.title))).scalars().all()
    if search:
        q = search.strip().lower()
        rows = [
            t for t in rows
            if q in (t.title or "").lower()
            or q in (t.author or "").lower()
            or q in (t.isbn or "").lower()
            or q in (t.department_or_subject or "").lower()
            or any(q in (c.accession_no or "").lower() for c in (t.copies or []))
        ]
    return [_serialize_title(t) for t in rows]


async def _generate_unique_accession_numbers(
    session: AsyncSession, tenant_id: int, prefix: str, count: int
) -> list[str]:
    clean_prefix = prefix.strip().upper().rstrip("-")
    existing_accs = set(
        (
            await session.execute(
                scoped(select(LibraryBookCopy.accession_no), LibraryBookCopy, tenant_id)
            )
        ).scalars().all()
    )
    seq = len(existing_accs) + 1001
    generated: list[str] = []
    while len(generated) < count:
        candidate = f"{clean_prefix}-{seq}"
        seq += 1
        if candidate not in existing_accs and candidate not in generated:
            generated.append(candidate)
    return generated


@router.post("/titles", status_code=status.HTTP_201_CREATED)
async def create_title(
    body: LibraryTitleIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.catalog.manage")),
):
    t = LibraryTitle(
        tenant_id=tenant_id,
        isbn=body.isbn.strip() if body.isbn else None,
        title=body.title.strip(),
        author=body.author.strip(),
        publisher=body.publisher,
        edition=body.edition,
        publication_year=body.publication_year,
        category=body.category.strip().upper(),
        department_or_subject=body.department_or_subject,
        call_number=body.call_number,
        reading_level=body.reading_level,
        digital_url=body.digital_url,
        is_reference_only=body.is_reference_only,
    )
    session.add(t)
    await session.flush()

    if body.initial_copies > 0:
        acc_nos = await _generate_unique_accession_numbers(
            session, tenant_id, body.accession_prefix or "ACC", body.initial_copies
        )
        for acc in acc_nos:
            session.add(
                LibraryBookCopy(
                    tenant_id=tenant_id,
                    title_id=t.id,
                    accession_no=acc,
                    shelf_location=body.shelf_location,
                    condition="GOOD",
                    status="AVAILABLE",
                )
            )

    await session.commit()
    await session.refresh(t)
    return _serialize_title(t)


@router.post("/titles/{title_id}/copies", status_code=status.HTTP_201_CREATED)
async def add_copies_to_title(
    title_id: int,
    body: AddCopiesIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.catalog.manage")),
):
    t = await require_owned(session, LibraryTitle, title_id, tenant_id)
    acc_nos = await _generate_unique_accession_numbers(
        session, tenant_id, body.accession_prefix, body.count
    )
    created = []
    for acc in acc_nos:
        cp = LibraryBookCopy(
            tenant_id=tenant_id,
            title_id=t.id,
            accession_no=acc,
            shelf_location=body.shelf_location,
            condition="GOOD",
            status="AVAILABLE",
        )
        session.add(cp)
        created.append(cp)

    await session.commit()
    for c in created:
        await session.refresh(c)
    return [
        {"id": c.id, "accession_no": c.accession_no, "shelf_location": c.shelf_location, "status": c.status}
        for c in created
    ]


@router.delete("/titles/{title_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_title(
    title_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.catalog.manage")),
):
    t = await require_owned(session, LibraryTitle, title_id, tenant_id)
    if any(c.status == "ISSUED" for c in (t.copies or [])):
        raise HTTPException(status.HTTP_409_CONFLICT, "Cannot delete title while copies are currently ISSUED")
    await session.delete(t)
    await session.commit()


@router.delete("/copies/{copy_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_copy(
    copy_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.catalog.manage")),
):
    cp = await require_owned(session, LibraryBookCopy, copy_id, tenant_id)
    if cp.status == "ISSUED":
        raise HTTPException(status.HTTP_409_CONFLICT, "Cannot delete an ISSUED book copy")
    await session.delete(cp)
    await session.commit()


# ==========================================
# 3. CIRCULATION DESK & PERSONAL BORROWING
# ==========================================
@router.get("/circulation")
async def list_circulation(
    status_filter: str | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.circulation.issue", "library.catalog.manage")),
):
    stmt = scoped(select(LibraryCirculation), LibraryCirculation, tenant_id)
    if status_filter and status_filter != "ALL" and status_filter != "OVERDUE":
        stmt = stmt.where(LibraryCirculation.status == status_filter.upper())
    rows = list((await session.execute(stmt.order_by(LibraryCirculation.id.desc()))).scalars().all())
    enriched = await _enrich_circulations(session, tenant_id, rows)
    if status_filter == "OVERDUE":
        enriched = [r for r in enriched if r["is_overdue"]]
    return enriched


@router.get("/my-books")
async def get_my_library_books(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("library.view", "library.circulation.issue", "library.catalog.manage")),
):
    """Self-service view for logged-in Student (linked_student_id) or Faculty/Staff (staff_user_id)."""
    linked_stu_id = getattr(user, "_linked_student_id", None)
    stmt = scoped(select(LibraryCirculation), LibraryCirculation, tenant_id)
    if linked_stu_id:
        stmt = stmt.where(LibraryCirculation.student_id == linked_stu_id)
    else:
        stmt = stmt.where(LibraryCirculation.staff_user_id == user.id)
    rows = list((await session.execute(stmt.order_by(LibraryCirculation.id.desc()))).scalars().all())
    return await _enrich_circulations(session, tenant_id, rows)


@router.post("/circulation/issue", status_code=status.HTTP_201_CREATED)
async def issue_book_endpoint(
    body: IssueBookIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("library.circulation.issue")),
):
    circ = await issue_book_copy(
        session=session,
        tenant_id=tenant_id,
        accession_no=body.accession_no,
        borrower_type=body.borrower_type,
        student_id=body.student_id,
        staff_user_id=body.staff_user_id,
        issued_by_id=user.id,
        issue_date=body.issue_date,
        remarks=body.remarks,
    )
    enriched = await _enrich_circulations(session, tenant_id, [circ])
    return enriched[0]


@router.post("/circulation/{circ_id}/return")
async def return_book_endpoint(
    circ_id: int,
    body: ReturnBookIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.circulation.issue")),
):
    circ = await return_book_copy(
        session=session,
        tenant_id=tenant_id,
        circulation_id=circ_id,
        return_date=body.return_date,
        fine_paid=body.fine_paid,
        condition=body.condition,
        mark_lost=body.mark_lost,
        remarks=body.remarks,
    )
    enriched = await _enrich_circulations(session, tenant_id, [circ])
    return enriched[0]


@router.post("/circulation/{circ_id}/renew")
async def renew_book_endpoint(
    circ_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.circulation.issue")),
):
    circ = await renew_book_circulation(session, tenant_id, circ_id)
    enriched = await _enrich_circulations(session, tenant_id, [circ])
    return enriched[0]


@router.patch("/circulation/{circ_id}/pay-fine")
async def mark_fine_paid_endpoint(
    circ_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("library.circulation.issue")),
):
    circ = await require_owned(session, LibraryCirculation, circ_id, tenant_id)
    circ.fine_paid = True
    await session.commit()
    await session.refresh(circ)
    enriched = await _enrich_circulations(session, tenant_id, [circ])
    return enriched[0]


# ==========================================
# 4. RESERVATIONS
# ==========================================
@router.get("/reservations")
async def list_reservations(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("library.view", "library.circulation.issue", "library.catalog.manage")),
):
    stmt = scoped(select(LibraryReservation), LibraryReservation, tenant_id)
    linked_stu_id = getattr(user, "_linked_student_id", None)
    if linked_stu_id and not user_has_permission(user, "library.circulation.issue", "library.catalog.manage"):
        stmt = stmt.where(LibraryReservation.student_id == linked_stu_id)

    rows = (await session.execute(stmt.order_by(LibraryReservation.id.desc()))).scalars().all()
    titles = {t.id: t for t in (await session.execute(scoped(select(LibraryTitle), LibraryTitle, tenant_id))).scalars().all()}
    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    users = {u.id: u for u in (await session.execute(select(User).where(User.college_id == tenant_id))).scalars().all()}

    return [
        {
            "id": r.id,
            "title_id": r.title_id,
            "book_title": titles[r.title_id].title if r.title_id in titles else None,
            "student_id": r.student_id,
            "staff_user_id": r.staff_user_id,
            "patron_name": (
                f"{students[r.student_id].roll_no} {students[r.student_id].name}"
                if r.student_id in students
                else (users[r.staff_user_id].email if r.staff_user_id in users else "Patron")
            ),
            "reserved_date": r.reserved_date.isoformat(),
            "status": r.status,
        }
        for r in rows
    ]


@router.post("/reservations", status_code=status.HTTP_201_CREATED)
async def create_reservation(
    body: ReservationIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("library.view", "library.circulation.issue", "library.catalog.manage")),
):
    await require_owned(session, LibraryTitle, body.title_id, tenant_id)
    policy = await get_or_create_library_policy(session, tenant_id)
    if not policy.allow_reservations:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Reservations are disabled by library policy")

    linked_stu_id = getattr(user, "_linked_student_id", None)
    target_stu_id = body.student_id
    target_staff_id = body.staff_user_id

    if not user_has_permission(user, "library.circulation.issue", "library.catalog.manage"):
        # Self-service reservation bound strictly to caller
        if linked_stu_id:
            target_stu_id = linked_stu_id
            target_staff_id = None
        else:
            target_stu_id = None
            target_staff_id = user.id
    elif target_stu_id is not None:
        await require_owned(session, Student, target_stu_id, tenant_id)
        target_staff_id = None
    elif target_staff_id is None:
        target_staff_id = user.id

    res = LibraryReservation(
        tenant_id=tenant_id,
        title_id=body.title_id,
        student_id=target_stu_id,
        staff_user_id=target_staff_id,
        reserved_date=date.today(),
        status="ACTIVE",
    )
    session.add(res)
    await session.commit()
    await session.refresh(res)
    return {
        "id": res.id,
        "title_id": res.title_id,
        "student_id": res.student_id,
        "staff_user_id": res.staff_user_id,
        "reserved_date": res.reserved_date.isoformat(),
        "status": res.status,
    }


@router.delete("/reservations/{res_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_reservation(
    res_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("library.view", "library.circulation.issue", "library.catalog.manage")),
):
    res = await require_owned(session, LibraryReservation, res_id, tenant_id)
    if not user_has_permission(user, "library.circulation.issue", "library.catalog.manage"):
        linked_stu_id = getattr(user, "_linked_student_id", None)
        if res.student_id != linked_stu_id and res.staff_user_id != user.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot cancel another patron's reservation")
    res.status = "CANCELLED"
    await session.commit()

