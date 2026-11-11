from datetime import datetime
from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class FeeStructure(Base, TenantMixin, TimestampMixin):
    __tablename__ = "fee_structures"
    __table_args__ = (
        UniqueConstraint("program_id", "academic_year", "quota", name="uq_fee_structure_prog_year_quota"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id"), index=True)
    academic_year: Mapped[str] = mapped_column(String(20))  # e.g. "2026-2027"
    quota: Mapped[str] = mapped_column(String(50), default="Merit")  # "Merit" | "Management" | "Government"
    total_amount: Mapped[float] = mapped_column(Float, default=0.0)

    items: Mapped[list["FeeItem"]] = relationship(
        "FeeItem", back_populates="structure", cascade="all, delete-orphan", lazy="selectin"
    )


class FeeItem(Base, TenantMixin, TimestampMixin):
    __tablename__ = "fee_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    fee_structure_id: Mapped[int] = mapped_column(ForeignKey("fee_structures.id", ondelete="CASCADE"), index=True)
    head_name: Mapped[str] = mapped_column(String(100))  # "Tuition Fee", "Lab Fee", "Exam Fee", "Library & Sports"
    amount: Mapped[float] = mapped_column(Float)

    structure: Mapped["FeeStructure"] = relationship("FeeStructure", back_populates="items")


class StudentFeeLedger(Base, TenantMixin, TimestampMixin):
    __tablename__ = "student_fee_ledgers"
    __table_args__ = (
        UniqueConstraint("student_id", "academic_year", name="uq_student_fee_ledger_year"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027")
    total_due: Mapped[float] = mapped_column(Float, default=0.0)
    total_paid: Mapped[float] = mapped_column(Float, default=0.0)
    balance: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(20), default="UNPAID")  # "PAID" | "PARTIAL" | "UNPAID"

    payments: Mapped[list["FeePayment"]] = relationship(
        "FeePayment", back_populates="ledger", cascade="all, delete-orphan", lazy="selectin"
    )


class FeePayment(Base, TenantMixin, TimestampMixin):
    __tablename__ = "fee_payments"
    __table_args__ = (
        UniqueConstraint("receipt_no", name="uq_payment_receipt_no"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    ledger_id: Mapped[int] = mapped_column(ForeignKey("student_fee_ledgers.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    receipt_no: Mapped[str] = mapped_column(String(50), index=True)  # e.g. "REC-2026-0001"
    amount_paid: Mapped[float] = mapped_column(Float)
    payment_mode: Mapped[str] = mapped_column(String(30), default="UPI")  # "UPI" | "CASH" | "CARD" | "NET_BANKING" | "CHEQUE"
    transaction_ref: Mapped[str | None] = mapped_column(String(100), nullable=True)
    paid_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    collected_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)

    ledger: Mapped["StudentFeeLedger"] = relationship("StudentFeeLedger", back_populates="payments", lazy="selectin")
