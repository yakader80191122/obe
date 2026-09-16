from sqlalchemy import (
    CheckConstraint, Enum as SAEnum, Float, ForeignKey, JSON, String, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.enums import AssessmentKind, Bloom
from app.models.base import Base, TenantMixin, TimestampMixin


class Student(Base, TenantMixin, TimestampMixin):
    __tablename__ = "students"
    __table_args__ = (UniqueConstraint("regulation_id", "roll_no", name="uq_student_reg_roll"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    roll_no: Mapped[str] = mapped_column(String(30))
    name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)



class Enrollment(Base, TenantMixin, TimestampMixin):
    __tablename__ = "enrollments"
    __table_args__ = (
        UniqueConstraint("student_id", "course_id", "term", name="uq_enrollment"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    term: Mapped[str] = mapped_column(String(20))


class Rubric(Base, TenantMixin, TimestampMixin):
    __tablename__ = "rubrics"
    __table_args__ = (UniqueConstraint("name", "tenant_id", name="uq_rubric_name_tenant"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(String(255))
    component_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    
    criteria: Mapped[list["RubricCriterion"]] = relationship(back_populates="rubric", cascade="all, delete-orphan", lazy="selectin")


class RubricCriterion(Base, TenantMixin, TimestampMixin):
    __tablename__ = "rubric_criteria"
    __table_args__ = (
        UniqueConstraint("rubric_id", "name", name="uq_criterion_rubric_name"),
        CheckConstraint("max_marks > 0", name="ck_criterion_max_marks"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    rubric_id: Mapped[int] = mapped_column(ForeignKey("rubrics.id", ondelete="CASCADE"), index=True)
    co_id: Mapped[int] = mapped_column(ForeignKey("cos.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(String(255))
    max_marks: Mapped[float] = mapped_column(Float)
    bloom: Mapped[Bloom] = mapped_column(SAEnum(Bloom, name="bloom"))
    performance_levels: Mapped[list | None] = mapped_column(JSON, nullable=True)

    rubric: Mapped["Rubric"] = relationship(back_populates="criteria")


class Assessment(Base, TenantMixin, TimestampMixin):
    __tablename__ = "assessments"
    __table_args__ = (
        UniqueConstraint("course_id", "name", "term", name="uq_assessment_course_name_term"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    kind: Mapped[AssessmentKind] = mapped_column(SAEnum(AssessmentKind, name="assessment_kind"))
    name: Mapped[str] = mapped_column(String(120))
    term: Mapped[str] = mapped_column(String(20))
    rubric_id: Mapped[int | None] = mapped_column(ForeignKey("rubrics.id", ondelete="SET NULL"), nullable=True)
    component_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    duration: Mapped[str | None] = mapped_column(String(50), nullable=True)
    instructions: Mapped[str | None] = mapped_column(String(500), nullable=True)


class Question(Base, TenantMixin, TimestampMixin):
    __tablename__ = "questions"
    __table_args__ = (
        UniqueConstraint("assessment_id", "number", name="uq_question_assessment_number"),
        CheckConstraint("max_marks > 0", name="ck_question_max_marks"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    assessment_id: Mapped[int] = mapped_column(ForeignKey("assessments.id"), index=True)
    co_id: Mapped[int] = mapped_column(ForeignKey("cos.id"), index=True)
    number: Mapped[str] = mapped_column(String(120))
    max_marks: Mapped[float] = mapped_column(Float)
    bloom: Mapped[Bloom] = mapped_column(SAEnum(Bloom, name="bloom"))
    text: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    section: Mapped[str | None] = mapped_column(String(50), nullable=True)
    choice_group: Mapped[str | None] = mapped_column(String(50), nullable=True)
    unit: Mapped[str | None] = mapped_column(String(50), nullable=True)


class Mark(Base, TenantMixin, TimestampMixin):
    __tablename__ = "marks"
    __table_args__ = (
        UniqueConstraint("question_id", "student_id", name="uq_mark_question_student"),
        CheckConstraint("marks >= 0", name="ck_mark_nonneg"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    marks: Mapped[float] = mapped_column(Float)
