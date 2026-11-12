from sqlalchemy import (
    CheckConstraint, Enum as SAEnum, ForeignKey, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.enums import Bloom, CoursePart
from app.models.base import Base, TenantMixin, TimestampMixin


class Course(Base, TenantMixin, TimestampMixin):
    __tablename__ = "courses"
    __table_args__ = (UniqueConstraint("regulation_id", "code", "semester", name="uq_course_reg_code_sem"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    code: Mapped[str] = mapped_column(String(30))
    title: Mapped[str] = mapped_column(String(255))
    credits: Mapped[int] = mapped_column()
    part: Mapped[CoursePart] = mapped_column(SAEnum(CoursePart, name="course_part"))
    semester: Mapped[int] = mapped_column()
    syllabus: Mapped[str | None] = mapped_column(Text, nullable=True)


class CO(Base, TenantMixin, TimestampMixin):
    __tablename__ = "cos"
    __table_args__ = (UniqueConstraint("course_id", "code", name="uq_co_course_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    code: Mapped[str] = mapped_column(String(20))
    statement: Mapped[str] = mapped_column(Text)
    bloom: Mapped[Bloom] = mapped_column(SAEnum(Bloom, name="bloom"))


class COPOMap(Base, TenantMixin, TimestampMixin):
    __tablename__ = "co_po_map"
    __table_args__ = (
        UniqueConstraint("co_id", "po_id", name="uq_co_po"),
        CheckConstraint("weight >= 1 AND weight <= 3", name="ck_co_po_weight"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    co_id: Mapped[int] = mapped_column(ForeignKey("cos.id"), index=True)
    po_id: Mapped[int] = mapped_column(ForeignKey("pos.id"), index=True)
    weight: Mapped[int] = mapped_column()


class COPSOMap(Base, TenantMixin, TimestampMixin):
    __tablename__ = "co_pso_map"
    __table_args__ = (
        UniqueConstraint("co_id", "pso_id", name="uq_co_pso"),
        CheckConstraint("weight >= 1 AND weight <= 3", name="ck_co_pso_weight"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    co_id: Mapped[int] = mapped_column(ForeignKey("cos.id"), index=True)
    pso_id: Mapped[int] = mapped_column(ForeignKey("psos.id"), index=True)
    weight: Mapped[int] = mapped_column()


class CourseNote(Base, TenantMixin, TimestampMixin):
    __tablename__ = "course_notes"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    term: Mapped[str] = mapped_column(String(20))
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    note_type: Mapped[str] = mapped_column(String(50))
    content: Mapped[str] = mapped_column(Text)
