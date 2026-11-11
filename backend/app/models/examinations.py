from datetime import date
from sqlalchemy import Date, Enum as SAEnum, Float, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class ExamHall(Base, TenantMixin, TimestampMixin):
    __tablename__ = "exam_halls"
    __table_args__ = (
        UniqueConstraint("tenant_id", "hall_code", name="uq_hall_tenant_code"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    hall_code: Mapped[str] = mapped_column(String(50))  # e.g. "LH-101"
    name: Mapped[str] = mapped_column(String(100))       # e.g. "Lecture Hall 101"
    rows: Mapped[int] = mapped_column(Integer, default=5)
    cols: Mapped[int] = mapped_column(Integer, default=6)
    benches_per_col: Mapped[int] = mapped_column(Integer, default=1)
    seats_per_bench: Mapped[int] = mapped_column(Integer, default=2)  # 2 students per bench (Left/Right)
    total_capacity: Mapped[int] = mapped_column(Integer, default=60)


class ExamSession(Base, TenantMixin, TimestampMixin):
    __tablename__ = "exam_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))  # e.g. "Nov/Dec 2026 End-Semester Examinations"
    session_date: Mapped[date] = mapped_column(Date)
    slot: Mapped[str] = mapped_column(String(20), default="FN")  # "FN" (Forenoon) | "AN" (Afternoon)
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027")


class GeneratedExamPaper(Base, TenantMixin, TimestampMixin):
    __tablename__ = "generated_exam_papers"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    exam_session_id: Mapped[int | None] = mapped_column(ForeignKey("exam_sessions.id"), nullable=True)
    title: Mapped[str] = mapped_column(String(255))
    duration_minutes: Mapped[int] = mapped_column(Integer, default=180)
    max_marks: Mapped[float] = mapped_column(Float, default=100.0)
    blueprint_json: Mapped[dict] = mapped_column(JSON)  # Sections, questions with text, CO, Bloom, marks


class SeatingAllocation(Base, TenantMixin, TimestampMixin):
    __tablename__ = "seating_allocations"
    __table_args__ = (
        UniqueConstraint("exam_session_id", "exam_hall_id", "bench_no", "seat_position", name="uq_seat_bench_pos"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    exam_session_id: Mapped[int] = mapped_column(ForeignKey("exam_sessions.id", ondelete="CASCADE"), index=True)
    exam_hall_id: Mapped[int] = mapped_column(ForeignKey("exam_halls.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    bench_no: Mapped[int] = mapped_column(Integer)
    seat_position: Mapped[str] = mapped_column(String(20), default="Left")  # "Left" | "Right"
