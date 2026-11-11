from sqlalchemy import ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class PEO(Base, TenantMixin, TimestampMixin):
    __tablename__ = "peos"
    __table_args__ = (UniqueConstraint("regulation_id", "code", name="uq_peo_reg_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    code: Mapped[str] = mapped_column(String(20))
    statement: Mapped[str] = mapped_column(Text)


class PO(Base, TenantMixin, TimestampMixin):
    __tablename__ = "pos"
    __table_args__ = (UniqueConstraint("regulation_id", "code", name="uq_po_reg_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    code: Mapped[str] = mapped_column(String(20))
    statement: Mapped[str] = mapped_column(Text)


class PSO(Base, TenantMixin, TimestampMixin):
    __tablename__ = "psos"
    __table_args__ = (UniqueConstraint("regulation_id", "code", name="uq_pso_reg_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    code: Mapped[str] = mapped_column(String(20))
    statement: Mapped[str] = mapped_column(Text)


class POPEOMap(Base, TenantMixin, TimestampMixin):
    __tablename__ = "po_peo_map"
    __table_args__ = (UniqueConstraint("po_id", "peo_id", name="uq_po_peo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    po_id: Mapped[int] = mapped_column(ForeignKey("pos.id"), index=True)
    peo_id: Mapped[int] = mapped_column(ForeignKey("peos.id"), index=True)


class PEOMissionMap(Base, TenantMixin, TimestampMixin):
    __tablename__ = "peo_mission_map"
    __table_args__ = (UniqueConstraint("peo_id", "mission_code", name="uq_peo_mission"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    peo_id: Mapped[int] = mapped_column(ForeignKey("peos.id", ondelete="CASCADE"), index=True)
    mission_code: Mapped[str] = mapped_column(String(20))
    weight: Mapped[int] = mapped_column(default=3)  # 1 = Low, 2 = Medium, 3 = High
    rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
