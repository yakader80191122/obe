from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.db import get_session
from app.enums import ApprovalState, Role
from app.models import ApprovalWorkflow, Course, Regulation, Student, User
from app.schemas.workflow import (
    ApprovalAuditLogOut,
    ApprovalWorkflowOut,
    PendingWorkflowItem,
    WorkflowTransitionIn,
)
from app.services.workflow import get_audit_trail, get_or_create_workflow, transition_workflow
from app.tenancy import get_tenant_id, require_owned, scoped

router = APIRouter(prefix="/workflows", tags=["workflows"])


async def _verify_entity_exists(
    session: AsyncSession,
    tenant_id: int,
    entity_type: str,
    entity_id: int,
):
    if entity_type == "course":
        await require_owned(session, Course, entity_id, tenant_id)
    elif entity_type == "regulation":
        await require_owned(session, Regulation, entity_id, tenant_id)
    elif entity_type == "student":
        await require_owned(session, Student, entity_id, tenant_id)
    else:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Unsupported entity_type: {entity_type}")


@router.get("/entity/{entity_type}/{entity_id}", response_model=ApprovalWorkflowOut)
async def get_workflow(
    entity_type: str,
    entity_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> ApprovalWorkflowOut:
    await _verify_entity_exists(session, tenant_id, entity_type, entity_id)
    workflow = await get_or_create_workflow(session, tenant_id, entity_type, entity_id)
    logs_raw = await get_audit_trail(session, workflow.id, tenant_id)

    logs_out = [
        ApprovalAuditLogOut(
            id=log.id,
            workflow_id=log.workflow_id,
            from_state=log.from_state,
            to_state=log.to_state,
            action=log.action,
            performed_by_id=log.performed_by_id,
            performed_by_email=email,
            performed_by_role=log.performed_by_role,
            comments=log.comments,
            created_at=log.created_at,
        )
        for log, email in logs_raw
    ]

    return ApprovalWorkflowOut(
        id=workflow.id,
        entity_type=workflow.entity_type,
        entity_id=workflow.entity_id,
        current_state=workflow.current_state,
        submitted_by_id=workflow.submitted_by_id,
        audit_logs=logs_out,
    )


@router.post("/entity/{entity_type}/{entity_id}/transition", response_model=ApprovalWorkflowOut)
async def transition_entity_workflow(
    entity_type: str,
    entity_id: int,
    body: WorkflowTransitionIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> ApprovalWorkflowOut:
    await _verify_entity_exists(session, tenant_id, entity_type, entity_id)
    workflow = await get_or_create_workflow(session, tenant_id, entity_type, entity_id)
    workflow, _ = await transition_workflow(session, workflow, body.action, user, body.comments)

    logs_raw = await get_audit_trail(session, workflow.id, tenant_id)
    logs_out = [
        ApprovalAuditLogOut(
            id=log.id,
            workflow_id=log.workflow_id,
            from_state=log.from_state,
            to_state=log.to_state,
            action=log.action,
            performed_by_id=log.performed_by_id,
            performed_by_email=email,
            performed_by_role=log.performed_by_role,
            comments=log.comments,
            created_at=log.created_at,
        )
        for log, email in logs_raw
    ]

    return ApprovalWorkflowOut(
        id=workflow.id,
        entity_type=workflow.entity_type,
        entity_id=workflow.entity_id,
        current_state=workflow.current_state,
        submitted_by_id=workflow.submitted_by_id,
        audit_logs=logs_out,
    )


@router.get("/pending", response_model=list[PendingWorkflowItem])
async def list_pending_workflows(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> list[PendingWorkflowItem]:
    target_states: set[ApprovalState] = set()

    if user.role in (Role.MODULE_COORDINATOR, Role.HOD, Role.IQAC, Role.SUPER_ADMIN):
        target_states.add(ApprovalState.SUBMITTED)
    if user.role in (Role.HOD, Role.IQAC, Role.SUPER_ADMIN):
        target_states.add(ApprovalState.MODULE_COORDINATOR)
    if user.role in (Role.BOS, Role.IQAC, Role.SUPER_ADMIN, Role.HOD):
        target_states.add(ApprovalState.HOD_APPROVED)

    if not target_states:
        return []

    stmt = (
        scoped(select(ApprovalWorkflow), ApprovalWorkflow, tenant_id)
        .where(ApprovalWorkflow.current_state.in_(target_states))
        .order_by(ApprovalWorkflow.updated_at.desc())
    )
    workflows = (await session.execute(stmt)).scalars().all()

    items = []
    for wf in workflows:
        title = f"{wf.entity_type.capitalize()} #{wf.entity_id}"
        if wf.entity_type == "course":
            course = (await session.execute(select(Course).where(Course.id == wf.entity_id))).scalar_one_or_none()
            if course:
                title = f"{course.code} - {course.title}"
        elif wf.entity_type == "regulation":
            reg = (await session.execute(select(Regulation).where(Regulation.id == wf.entity_id))).scalar_one_or_none()
            if reg:
                title = f"Regulation {reg.code} ({reg.year})"
        elif wf.entity_type == "student":
            student = (await session.execute(select(Student).where(Student.id == wf.entity_id))).scalar_one_or_none()
            if student:
                title = f"Student: {student.roll_no} - {student.name}"

        items.append(
            PendingWorkflowItem(
                workflow_id=wf.id,
                entity_type=wf.entity_type,
                entity_id=wf.entity_id,
                current_state=wf.current_state,
                entity_title=title,
                submitted_by_id=wf.submitted_by_id,
            )
        )

    return items
