from datetime import datetime
from pydantic import BaseModel, ConfigDict

from app.enums import ApprovalAction, ApprovalState, Role


class ApprovalAuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    workflow_id: int
    from_state: ApprovalState
    to_state: ApprovalState
    action: ApprovalAction
    performed_by_id: int
    performed_by_email: str
    performed_by_role: Role
    comments: str | None = None
    created_at: datetime


class ApprovalWorkflowOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entity_type: str
    entity_id: int
    current_state: ApprovalState
    submitted_by_id: int | None = None
    audit_logs: list[ApprovalAuditLogOut] = []


class WorkflowTransitionIn(BaseModel):
    action: ApprovalAction
    comments: str | None = None


class PendingWorkflowItem(BaseModel):
    workflow_id: int
    entity_type: str
    entity_id: int
    current_state: ApprovalState
    entity_title: str | None = None
    submitted_by_id: int | None = None
