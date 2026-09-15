from sqlalchemy import Enum as SAEnum, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.enums import ApprovalAction, ApprovalState, Role
from app.models.base import Base, TenantMixin, TimestampMixin


class ApprovalWorkflow(Base, TenantMixin, TimestampMixin):
    __tablename__ = "approval_workflows"
    __table_args__ = (
        UniqueConstraint("tenant_id", "entity_type", "entity_id", name="uq_workflow_entity"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    entity_type: Mapped[str] = mapped_column(String(50), index=True)
    entity_id: Mapped[int] = mapped_column(index=True)
    current_state: Mapped[ApprovalState] = mapped_column(
        SAEnum(ApprovalState, name="approval_state"),
        default=ApprovalState.DRAFT,
    )
    submitted_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class ApprovalAuditLog(Base, TenantMixin, TimestampMixin):
    __tablename__ = "approval_audit_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    workflow_id: Mapped[int] = mapped_column(ForeignKey("approval_workflows.id", ondelete="CASCADE"), index=True)
    from_state: Mapped[ApprovalState] = mapped_column(SAEnum(ApprovalState, name="approval_state"))
    to_state: Mapped[ApprovalState] = mapped_column(SAEnum(ApprovalState, name="approval_state"))
    action: Mapped[ApprovalAction] = mapped_column(SAEnum(ApprovalAction, name="approval_action"))
    performed_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    performed_by_role: Mapped[Role] = mapped_column(
        SAEnum(Role, name="role", values_callable=lambda e: [m.value for m in e])
    )
    comments: Mapped[str | None] = mapped_column(Text, nullable=True)
