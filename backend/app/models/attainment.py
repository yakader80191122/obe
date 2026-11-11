from sqlalchemy import CheckConstraint, Enum as SAEnum, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.enums import AttainmentMethod
from app.models.base import Base, TenantMixin, TimestampMixin


class AttainmentConfig(Base, TenantMixin, TimestampMixin):
    __tablename__ = "attainment_configs"
    __table_args__ = (
        UniqueConstraint("regulation_id", name="uq_attainment_config_regulation"),
        CheckConstraint("target_pct >= 0 AND target_pct <= 100", name="ck_atc_target"),
        CheckConstraint("l1_min >= 0 AND l3_min <= 100", name="ck_atc_band_range"),
        CheckConstraint("l1_min <= l2_min AND l2_min <= l3_min", name="ck_atc_band_order"),
        CheckConstraint(
            "internal_weight >= 0 AND external_weight >= 0 "
            "AND direct_weight >= 0 AND indirect_weight >= 0",
            name="ck_atc_weights",
        ),
        CheckConstraint("target_level >= 0 AND target_level <= 3", name="ck_atc_target_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    target_pct: Mapped[float] = mapped_column(Float, default=60.0)
    method: Mapped[AttainmentMethod] = mapped_column(
        SAEnum(AttainmentMethod, name="attainment_method"), default=AttainmentMethod.BAND
    )
    direct_scale: Mapped[str] = mapped_column(String(20), default="discrete", server_default="discrete")
    l1_min: Mapped[float] = mapped_column(Float, default=50.0)
    l2_min: Mapped[float] = mapped_column(Float, default=60.0)
    l3_min: Mapped[float] = mapped_column(Float, default=70.0)
    target_level: Mapped[float] = mapped_column(Float, default=2.0, server_default="2.0")
    internal_weight: Mapped[float] = mapped_column(Float, default=0.2)
    external_weight: Mapped[float] = mapped_column(Float, default=0.8)
    direct_weight: Mapped[float] = mapped_column(Float, default=1.0)
    indirect_weight: Mapped[float] = mapped_column(Float, default=0.0)
    po_formula: Mapped[str] = mapped_column(String(30), default="weighted_avg", server_default="weighted_avg")
    po_direct_weight: Mapped[float] = mapped_column(Float, default=0.8, server_default="0.8")
    po_indirect_weight: Mapped[float] = mapped_column(Float, default=0.2, server_default="0.2")
    indirect_method: Mapped[str] = mapped_column(String(30), default="band_mean", server_default="band_mean")
    indirect_likert_max: Mapped[int] = mapped_column(Integer, default=5, server_default="5")
    indirect_min_rating: Mapped[int] = mapped_column(Integer, default=4, server_default="4")
