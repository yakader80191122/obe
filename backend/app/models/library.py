"""Library Management & Operations Models (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools and Colleges/Universities:
- LibraryPolicy: Configurable borrowing limits, loan days & overdue fine rates.
- LibraryTitle: Bibliographic records (Books, Textbooks, Journals, E-Resources).
- LibraryBookCopy: Individual barcoded / accessioned physical copies on shelves.
- LibraryCirculation: Issue / Return / Renewal ledger & overdue fine computation.
- LibraryReservation: Hold queue for checked-out titles.
"""
from __future__ import annotations

from datetime import date
from sqlalchemy import Boolean, Date, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class LibraryPolicy(Base, TenantMixin, TimestampMixin):
    """Per-institution lending quotas and daily fine rules."""
    __tablename__ = "library_policies"
    __table_args__ = (UniqueConstraint("tenant_id", name="uq_library_policy_tenant"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    student_max_books: Mapped[int] = mapped_column(Integer, default=4)
    student_loan_days: Mapped[int] = mapped_column(Integer, default=14)
    faculty_max_books: Mapped[int] = mapped_column(Integer, default=10)
    faculty_loan_days: Mapped[int] = mapped_column(Integer, default=30)
    daily_fine_amount: Mapped[float] = mapped_column(Float, default=2.0)
    allow_reservations: Mapped[bool] = mapped_column(Boolean, default=True)


class LibraryTitle(Base, TenantMixin, TimestampMixin):
    """Catalog bibliographic entry (print book, textbook, reference, journal, e-resource)."""
    __tablename__ = "library_titles"

    id: Mapped[int] = mapped_column(primary_key=True)
    isbn: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(255), index=True)
    author: Mapped[str] = mapped_column(String(255))
    publisher: Mapped[str | None] = mapped_column(String(150), nullable=True)
    edition: Mapped[str | None] = mapped_column(String(50), nullable=True)
    publication_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # TEXTBOOK | REFERENCE | FICTION | JOURNAL | E_RESOURCE | THESIS
    category: Mapped[str] = mapped_column(String(50), default="TEXTBOOK", index=True)
    department_or_subject: Mapped[str | None] = mapped_column(String(120), nullable=True)
    call_number: Mapped[str | None] = mapped_column(String(60), nullable=True)
    reading_level: Mapped[str | None] = mapped_column(String(60), nullable=True)
    digital_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_reference_only: Mapped[bool] = mapped_column(Boolean, default=False)

    copies: Mapped[list["LibraryBookCopy"]] = relationship(
        "LibraryBookCopy", back_populates="book_title", cascade="all, delete-orphan", lazy="selectin"
    )


class LibraryBookCopy(Base, TenantMixin, TimestampMixin):
    """Physical copy identified by unique accession / barcode number inside a tenant."""
    __tablename__ = "library_book_copies"
    __table_args__ = (UniqueConstraint("tenant_id", "accession_no", name="uq_library_copy_accession"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    title_id: Mapped[int] = mapped_column(ForeignKey("library_titles.id", ondelete="CASCADE"), index=True)
    accession_no: Mapped[str] = mapped_column(String(60), index=True)
    shelf_location: Mapped[str | None] = mapped_column(String(80), nullable=True)
    condition: Mapped[str] = mapped_column(String(30), default="GOOD")  # GOOD | FAIR | DAMAGED | LOST
    status: Mapped[str] = mapped_column(String(30), default="AVAILABLE", index=True)  # AVAILABLE | ISSUED | MAINTENANCE | LOST

    book_title: Mapped["LibraryTitle"] = relationship("LibraryTitle", back_populates="copies")


class LibraryCirculation(Base, TenantMixin, TimestampMixin):
    """Book checkout, renewal, return, and fine tracking record."""
    __tablename__ = "library_circulations"

    id: Mapped[int] = mapped_column(primary_key=True)
    copy_id: Mapped[int] = mapped_column(ForeignKey("library_book_copies.id", ondelete="CASCADE"), index=True)
    title_id: Mapped[int] = mapped_column(ForeignKey("library_titles.id", ondelete="CASCADE"), index=True)
    borrower_type: Mapped[str] = mapped_column(String(20), default="STUDENT")  # STUDENT | STAFF
    student_id: Mapped[int | None] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), nullable=True, index=True)
    staff_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    issued_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    issued_at: Mapped[date] = mapped_column(Date, index=True)
    due_date: Mapped[date] = mapped_column(Date, index=True)
    returned_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    renew_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(30), default="ISSUED", index=True)  # ISSUED | RETURNED | LOST
    fine_amount: Mapped[float] = mapped_column(Float, default=0.0)
    fine_paid: Mapped[bool] = mapped_column(Boolean, default=False)
    remarks: Mapped[str | None] = mapped_column(String(255), nullable=True)


class LibraryReservation(Base, TenantMixin, TimestampMixin):
    """Reservation hold placed by a student or staff member on a book title."""
    __tablename__ = "library_reservations"

    id: Mapped[int] = mapped_column(primary_key=True)
    title_id: Mapped[int] = mapped_column(ForeignKey("library_titles.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int | None] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), nullable=True, index=True)
    staff_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    reserved_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", index=True)  # ACTIVE | FULFILLED | CANCELLED
