from datetime import date
from sqlalchemy import Date, Enum as SAEnum, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class AttendanceConfig(Base, TenantMixin, TimestampMixin):
    __tablename__ = "attendance_configs"
    __table_args__ = (UniqueConstraint("tenant_id", name="uq_attendance_config_tenant"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    threshold_pct: Mapped[float] = mapped_column(Float, default=75.0)       # Mandatory minimum (e.g. 75%)
    condonation_min_pct: Mapped[float] = mapped_column(Float, default=65.0) # Medical / condonation range (65%-74.99%)


class AttendanceSession(Base, TenantMixin, TimestampMixin):
    __tablename__ = "attendance_sessions"
    __table_args__ = (
        UniqueConstraint("course_id", "date", "slot", name="uq_session_course_date_slot"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    faculty_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    slot: Mapped[str] = mapped_column(String(50))  # e.g. "Hour 1 (09:00 - 10:00)"
    term: Mapped[str] = mapped_column(String(20), default="2026-Odd")
    topic: Mapped[str | None] = mapped_column(String(255), nullable=True)

    records: Mapped[list["AttendanceRecord"]] = relationship(
        "AttendanceRecord", back_populates="session", cascade="all, delete-orphan", lazy="selectin"
    )


class AttendanceRecord(Base, TenantMixin, TimestampMixin):
    __tablename__ = "attendance_records"
    __table_args__ = (
        UniqueConstraint("session_id", "student_id", name="uq_record_session_student"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("attendance_sessions.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="PRESENT")  # "PRESENT" | "ABSENT" | "ON_DUTY" | "LATE"
    remarks: Mapped[str | None] = mapped_column(String(255), nullable=True)

    session: Mapped["AttendanceSession"] = relationship("AttendanceSession", back_populates="records")
