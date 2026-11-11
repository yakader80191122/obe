from datetime import date

from sqlalchemy import Boolean, CheckConstraint, Date, Float
from sqlalchemy import Enum as SAEnum
from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.enums import Role
from app.models.base import Base, TimestampMixin


class User(Base, TimestampMixin):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role = 'super_admin' OR college_id IS NOT NULL",
                        name="ck_user_college_required"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(
        SAEnum(Role, name="role", values_callable=lambda e: [m.value for m in e])
    )
    # Null only for SUPER_ADMIN (cross-tenant).
    college_id: Mapped[int | None] = mapped_column(
        ForeignKey("colleges.id"), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")

    # Optional Faculty / Staff Directory & Qualification Details
    full_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    employee_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True
    )
    designation: Mapped[str | None] = mapped_column(String(120), nullable=True)
    highest_qualification: Mapped[str | None] = mapped_column(String(120), nullable=True)
    specialization: Mapped[str | None] = mapped_column(String(150), nullable=True)
    experience_years: Mapped[float | None] = mapped_column(Float, nullable=True)
    date_of_joining: Mapped[date | None] = mapped_column(Date, nullable=True)
    phd_awarded: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    net_set_qualified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    bed_ctet_qualified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
