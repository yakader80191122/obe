from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class CurriculumRevisionLog(Base, TenantMixin, TimestampMixin):
    __tablename__ = "curriculum_revision_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    course_id: Mapped[int | None] = mapped_column(ForeignKey("courses.id"), nullable=True, index=True)
    cqi_action_id: Mapped[int | None] = mapped_column(ForeignKey("cqi_actions.id"), nullable=True, index=True)
    meeting_no: Mapped[str] = mapped_column(String(50))
    meeting_date: Mapped[str] = mapped_column(String(20))
    agenda_item: Mapped[str] = mapped_column(String(255))
    revision_type: Mapped[str] = mapped_column(String(50))
    recommendation: Mapped[str] = mapped_column(Text)
    action_taken: Mapped[str] = mapped_column(Text)
    effective_term: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(30), default="PROPOSED")
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
