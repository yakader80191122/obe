from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class College(Base, TimestampMixin):
    __tablename__ = "colleges"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    code: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    logo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    primary_color: Mapped[str | None] = mapped_column(String(30), nullable=True)
    vision: Mapped[str | None] = mapped_column(Text, nullable=True)
    mission: Mapped[str | None] = mapped_column(Text, nullable=True)


class Department(Base, TenantMixin, TimestampMixin):
    __tablename__ = "departments"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    code: Mapped[str] = mapped_column(String(50))
    vision: Mapped[str | None] = mapped_column(Text, nullable=True)
    mission: Mapped[str | None] = mapped_column(Text, nullable=True)


def infer_program_duration(level: str | None, degree: str | None) -> int:
    """Infer standard duration in years (1..5+) when a program does not store an explicit duration."""
    deg = (degree or "").upper().replace(".", "").strip()
    lvl = (level or "").upper().strip()
    if any(k in deg for k in ("BARCH", "PHARMD", "MBBS", "INTEGRATED")):
        return 5
    if any(k in deg for k in ("BTECH", "BE", "BPHARM")):
        return 4
    if any(k in deg for k in ("PGDIPLOMA", "PGD")):
        return 1
    if lvl == "PG" or any(k in deg for k in ("MTECH", "ME", "MSC", "MA", "MCOM", "MBA", "MCA")):
        return 2
    if any(k in deg for k in ("BSC", "BA", "BCOM", "BBA", "BCA", "BED")):
        return 3
    if lvl == "PHD":
        return 3
    return 4 if lvl == "UG" else 2


class Program(Base, TenantMixin, TimestampMixin):
    __tablename__ = "programs"

    id: Mapped[int] = mapped_column(primary_key=True)
    department_id: Mapped[int] = mapped_column(ForeignKey("departments.id"))
    name: Mapped[str] = mapped_column(String(255))
    level: Mapped[str] = mapped_column(String(20), default="UG")  # "UG" | "PG" | "PhD"
    degree: Mapped[str | None] = mapped_column(String(50), nullable=True)  # e.g. "B.Tech", "M.Tech"
    duration_years: Mapped[int | None] = mapped_column(nullable=True)
    vision: Mapped[str | None] = mapped_column(Text, nullable=True)
    mission: Mapped[str | None] = mapped_column(Text, nullable=True)


class Regulation(Base, TenantMixin, TimestampMixin):
    __tablename__ = "regulations"

    id: Mapped[int] = mapped_column(primary_key=True)
    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id"))
    code: Mapped[str] = mapped_column(String(50))
    year: Mapped[int] = mapped_column()

