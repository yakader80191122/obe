from sqlalchemy import ForeignKey, JSON, Float, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class AttainmentSnapshot(Base, TenantMixin, TimestampMixin):
    __tablename__ = "attainment_snapshots"

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    academic_year: Mapped[str] = mapped_column(String(50), index=True)
    entity_type: Mapped[str] = mapped_column(String(20))  # "PO", "PSO", "PEO", "CO"
    target_level: Mapped[float] = mapped_column(Float, default=2.0)
    attained_level: Mapped[float] = mapped_column(Float)
    direct_level: Mapped[float | None] = mapped_column(Float, nullable=True)
    indirect_level: Mapped[float | None] = mapped_column(Float, nullable=True)
    details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
