"""Course Registration & Automated Timetable Engine Models (Multi-Tenant SaaS).

Decoupled module working dynamically for both K-12 Schools and Colleges/Universities:
- CampusRoom: Lecture halls, Labs, Smart classrooms, Homerooms.
- TimetablePeriodTemplate: Institution bell schedule with start/end times and breaks.
- AcademicSection: Class sections (e.g. Grade 10-A or B.E. CSE Sem 3 Batch A).
- TimetableEntry: Conflict-free scheduled slots (Day x Period -> Course + Faculty + Room).
- RegistrationWindow: Fixed Class vs CBCS Elective registration window & credit limits.
- CourseOfferingQuota: Per-term seat caps and prerequisite constraints.
- CourseRegistrationRequest: Student course registration workflow synced with OBE Enrollment.
"""
from __future__ import annotations

from sqlalchemy import Boolean, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class CampusRoom(Base, TenantMixin, TimestampMixin):
    """Physical teaching space (Classroom, Lab, Seminar Hall, Homeroom)."""
    __tablename__ = "campus_rooms"
    __table_args__ = (UniqueConstraint("tenant_id", "code", name="uq_campus_room_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(50), index=True)
    name: Mapped[str] = mapped_column(String(150))
    building: Mapped[str | None] = mapped_column(String(100), nullable=True)
    capacity: Mapped[int] = mapped_column(Integer, default=60)
    room_type: Mapped[str] = mapped_column(String(40), default="LECTURE")  # LECTURE | LAB | SMART_CLASS | HOMEROOM


class TimetablePeriodTemplate(Base, TenantMixin, TimestampMixin):
    """Daily bell/hour schedule configured for the institution."""
    __tablename__ = "timetable_period_templates"
    __table_args__ = (UniqueConstraint("tenant_id", "period_number", name="uq_period_template_num"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    period_number: Mapped[int] = mapped_column(Integer)
    label: Mapped[str] = mapped_column(String(80))
    start_time: Mapped[str] = mapped_column(String(15))
    end_time: Mapped[str] = mapped_column(String(15))
    is_break: Mapped[bool] = mapped_column(Boolean, default=False)


class AcademicSection(Base, TenantMixin, TimestampMixin):
    """Class Section or Student Batch Cohort (e.g., '10-A' in Schools or 'CSE-3A' in Colleges)."""
    __tablename__ = "academic_sections"
    __table_args__ = (
        UniqueConstraint("tenant_id", "regulation_id", "term", "code", name="uq_academic_section_code"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id", ondelete="CASCADE"), index=True)
    term: Mapped[str] = mapped_column(String(30), index=True)
    semester: Mapped[int] = mapped_column(Integer, default=1)
    code: Mapped[str] = mapped_column(String(50))
    name: Mapped[str] = mapped_column(String(150))
    homeroom_id: Mapped[int | None] = mapped_column(
        ForeignKey("campus_rooms.id", ondelete="SET NULL"), nullable=True
    )
    coordinator_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class TimetableEntry(Base, TenantMixin, TimestampMixin):
    """Scheduled weekly teaching slot for a section, course, faculty, and room."""
    __tablename__ = "timetable_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    term: Mapped[str] = mapped_column(String(30), index=True)
    section_id: Mapped[int] = mapped_column(ForeignKey("academic_sections.id", ondelete="CASCADE"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    faculty_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    room_id: Mapped[int | None] = mapped_column(ForeignKey("campus_rooms.id", ondelete="SET NULL"), nullable=True, index=True)
    day_of_week: Mapped[str] = mapped_column(String(10), index=True)  # MON | TUE | WED | THU | FRI | SAT
    period_number: Mapped[int] = mapped_column(Integer, index=True)
    slot_type: Mapped[str] = mapped_column(String(30), default="LECTURE")  # LECTURE | LAB | TUTORIAL | ACTIVITY


class RegistrationWindow(Base, TenantMixin, TimestampMixin):
    """Term registration configuration supporting Fixed Class (School) & CBCS Electives (College)."""
    __tablename__ = "registration_windows"
    __table_args__ = (
        UniqueConstraint("tenant_id", "regulation_id", "term", name="uq_reg_window_reg_term"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id", ondelete="CASCADE"), index=True)
    term: Mapped[str] = mapped_column(String(30), index=True)
    title: Mapped[str] = mapped_column(String(150))
    mode: Mapped[str] = mapped_column(String(40), default="CBCS_ELECTIVE")  # FIXED_CLASS | CBCS_ELECTIVE
    min_credits: Mapped[int] = mapped_column(Integer, default=12)
    max_credits: Mapped[int] = mapped_column(Integer, default=28)
    is_open: Mapped[bool] = mapped_column(Boolean, default=True)


class CourseOfferingQuota(Base, TenantMixin, TimestampMixin):
    """Course-specific seat limits, elective flag, and prerequisite rule per term."""
    __tablename__ = "course_offering_quotas"
    __table_args__ = (
        UniqueConstraint("tenant_id", "course_id", "term", name="uq_course_quota_term"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    term: Mapped[str] = mapped_column(String(30), index=True)
    max_seats: Mapped[int] = mapped_column(Integer, default=60)
    is_elective: Mapped[bool] = mapped_column(Boolean, default=False)
    prerequisite_course_id: Mapped[int | None] = mapped_column(
        ForeignKey("courses.id", ondelete="SET NULL"), nullable=True
    )


class CourseRegistrationRequest(Base, TenantMixin, TimestampMixin):
    """Student course/elective registration record synced to OBE Enrollment on approval."""
    __tablename__ = "course_registration_requests"
    __table_args__ = (
        UniqueConstraint("tenant_id", "student_id", "course_id", "term", name="uq_reg_req_stu_course_term"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"), index=True)
    term: Mapped[str] = mapped_column(String(30), index=True)
    status: Mapped[str] = mapped_column(String(20), default="APPROVED", index=True)  # PENDING | APPROVED | WAITLISTED | DROPPED
    remarks: Mapped[str | None] = mapped_column(String(255), nullable=True)

