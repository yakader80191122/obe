from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.enums import ApprovalAction, ApprovalState, Role
from app.models import ApprovalAuditLog, ApprovalWorkflow, User


TRANSITION_MAP: dict[tuple[ApprovalState, ApprovalAction], tuple[ApprovalState, set[Role]]] = {
    # (current_state, action) -> (next_state, allowed_roles)
    (ApprovalState.DRAFT, ApprovalAction.SUBMIT): (
        ApprovalState.SUBMITTED,
        {Role.FACULTY, Role.MODULE_COORDINATOR, Role.HOD, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.SUBMITTED, ApprovalAction.APPROVE_MC): (
        ApprovalState.MODULE_COORDINATOR,
        {Role.MODULE_COORDINATOR, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.SUBMITTED, ApprovalAction.APPROVE_HOD): (
        ApprovalState.HOD_APPROVED,
        {Role.HOD, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.SUBMITTED, ApprovalAction.APPROVE_BOS): (
        ApprovalState.BOS_APPROVED,
        {Role.BOS, Role.IQAC, Role.SUPER_ADMIN, Role.HOD},
    ),
    (ApprovalState.MODULE_COORDINATOR, ApprovalAction.APPROVE_HOD): (
        ApprovalState.HOD_APPROVED,
        {Role.HOD, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.MODULE_COORDINATOR, ApprovalAction.APPROVE_BOS): (
        ApprovalState.BOS_APPROVED,
        {Role.BOS, Role.IQAC, Role.SUPER_ADMIN, Role.HOD},
    ),
    (ApprovalState.HOD_APPROVED, ApprovalAction.APPROVE_BOS): (
        ApprovalState.BOS_APPROVED,
        {Role.BOS, Role.IQAC, Role.SUPER_ADMIN, Role.HOD},
    ),
    # Rejections & Request Changes send back to DRAFT
    (ApprovalState.SUBMITTED, ApprovalAction.REJECT): (
        ApprovalState.DRAFT,
        {Role.MODULE_COORDINATOR, Role.HOD, Role.BOS, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.SUBMITTED, ApprovalAction.REQUEST_CHANGES): (
        ApprovalState.DRAFT,
        {Role.MODULE_COORDINATOR, Role.HOD, Role.BOS, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.MODULE_COORDINATOR, ApprovalAction.REJECT): (
        ApprovalState.DRAFT,
        {Role.HOD, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.MODULE_COORDINATOR, ApprovalAction.REQUEST_CHANGES): (
        ApprovalState.DRAFT,
        {Role.HOD, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.HOD_APPROVED, ApprovalAction.REJECT): (
        ApprovalState.DRAFT,
        {Role.BOS, Role.IQAC, Role.SUPER_ADMIN},
    ),
    (ApprovalState.HOD_APPROVED, ApprovalAction.REQUEST_CHANGES): (
        ApprovalState.DRAFT,
        {Role.BOS, Role.IQAC, Role.SUPER_ADMIN},
    ),
    # Re-opening a Bos-Approved workflow to draft
    (ApprovalState.BOS_APPROVED, ApprovalAction.REQUEST_CHANGES): (
        ApprovalState.DRAFT,
        {Role.BOS, Role.IQAC, Role.SUPER_ADMIN},
    ),
}


async def get_or_create_workflow(
    session: AsyncSession,
    tenant_id: int,
    entity_type: str,
    entity_id: int,
    default_state: ApprovalState = ApprovalState.DRAFT,
) -> ApprovalWorkflow:
    stmt = select(ApprovalWorkflow).where(
        ApprovalWorkflow.tenant_id == tenant_id,
        ApprovalWorkflow.entity_type == entity_type,
        ApprovalWorkflow.entity_id == entity_id,
    )
    workflow = (await session.execute(stmt)).scalar_one_or_none()
    if workflow is None:
        workflow = ApprovalWorkflow(
            tenant_id=tenant_id,
            entity_type=entity_type,
            entity_id=entity_id,
            current_state=default_state,
        )
        session.add(workflow)
        await session.commit()
        await session.refresh(workflow)
    return workflow


async def transition_workflow(
    session: AsyncSession,
    workflow: ApprovalWorkflow,
    action: ApprovalAction,
    user: User,
    comments: str | None = None,
) -> tuple[ApprovalWorkflow, ApprovalAuditLog]:
    key = (workflow.current_state, action)
    if key not in TRANSITION_MAP:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Invalid action '{action.value}' for current workflow state '{workflow.current_state.value}'",
        )

    next_state, allowed_roles = TRANSITION_MAP[key]
    if user.role not in allowed_roles:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            f"Role '{user.role.value}' is not authorized to perform action '{action.value}' at state '{workflow.current_state.value}'",
        )

    if action in (ApprovalAction.REJECT, ApprovalAction.REQUEST_CHANGES) and not (comments and comments.strip()):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Comments are mandatory when rejecting or requesting changes",
        )

    from_state = workflow.current_state
    workflow.current_state = next_state
    if action == ApprovalAction.SUBMIT:
        workflow.submitted_by_id = user.id

    log_entry = ApprovalAuditLog(
        workflow_id=workflow.id,
        tenant_id=workflow.tenant_id,
        from_state=from_state,
        to_state=next_state,
        action=action,
        performed_by_id=user.id,
        performed_by_role=user.role,
        comments=comments,
    )
    session.add(log_entry)
    await session.commit()
    await session.refresh(workflow)
    await session.refresh(log_entry)

    return workflow, log_entry


async def get_audit_trail(
    session: AsyncSession,
    workflow_id: int,
    tenant_id: int,
) -> list[tuple[ApprovalAuditLog, str]]:
    stmt = (
        select(ApprovalAuditLog, User.email)
        .join(User, ApprovalAuditLog.performed_by_id == User.id)
        .where(
            ApprovalAuditLog.workflow_id == workflow_id,
            ApprovalAuditLog.tenant_id == tenant_id,
        )
        .order_by(ApprovalAuditLog.created_at.asc())
    )
    res = (await session.execute(stmt)).all()
    return res


async def ensure_curriculum_editable(
    session: AsyncSession,
    tenant_id: int,
    entity_type: str,
    entity_id: int,
) -> None:
    stmt = select(ApprovalWorkflow).where(
        ApprovalWorkflow.tenant_id == tenant_id,
        ApprovalWorkflow.entity_type == entity_type,
        ApprovalWorkflow.entity_id == entity_id,
    )
    workflow = (await session.execute(stmt)).scalar_one_or_none()
    if workflow and workflow.current_state == ApprovalState.BOS_APPROVED:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Curriculum is BoS Approved and locked against direct edits. Request changes or reopen workflow to make modifications.",
        )

