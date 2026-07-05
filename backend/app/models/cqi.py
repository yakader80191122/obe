from sqlalchemy import Enum as SAEnum
from sqlalchemy import Float, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.enums import CQIStatus, CQITargetKind
from app.models.base import Base, TenantMixin, TimestampMixin


class CQIAction(Base, TenantMixin, TimestampMixin):
    __tablename__ = "cqi_actions"
    __table_args__ = (
        UniqueConstraint("regulation_id", "term", "target_kind", "target_id",
                         name="uq_cqi_action_gap_term"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    term: Mapped[str] = mapped_column(String(20))
    target_kind: Mapped[CQITargetKind] = mapped_column(
        SAEnum(CQITargetKind, name="cqi_target_kind")
    )
    target_id: Mapped[int] = mapped_column()
    target_code: Mapped[str] = mapped_column(String(20))
    course_id: Mapped[int | None] = mapped_column(ForeignKey("courses.id"), nullable=True)
    observed_level: Mapped[float] = mapped_column(Float)
    target_level: Mapped[float] = mapped_column(Float)
    diagnosis: Mapped[str] = mapped_column(Text)
    action: Mapped[str] = mapped_column(Text)
    status: Mapped[CQIStatus] = mapped_column(
        SAEnum(CQIStatus, name="cqi_status"), default=CQIStatus.DRAFT
    )
    provider: Mapped[str | None] = mapped_column(String(20), nullable=True)
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
