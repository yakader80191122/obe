from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.cqi import run_cqi
from app.agent.llm import LLMClient, NoProviderAvailable, get_llm_client
from app.db import get_session
from app.enums import CQIStatus, Role
from app.models import CQIAction, Regulation, User
from app.schemas.cqi import CQIActionOut, CQIActionPatch, CQIRunIn
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["cqi"])
_runner = require_roles(Role.IQAC, Role.HOD)
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


@router.post("/regulations/{regulation_id}/cqi/run", response_model=list[CQIActionOut])
async def run(regulation_id: int, body: CQIRunIn,
              tenant_id: int = Depends(get_tenant_id),
              session: AsyncSession = Depends(get_session),
              _: object = Depends(_runner),
              client: LLMClient = Depends(get_llm_client)) -> list[CQIAction]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    try:
        return await run_cqi(session, tenant_id, regulation_id, body.term, client)
    except NoProviderAvailable as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc))


@router.get("/regulations/{regulation_id}/cqi/actions", response_model=list[CQIActionOut])
async def list_actions(regulation_id: int,
                       term: str | None = None,
                       status_filter: CQIStatus | None = Query(default=None, alias="status"),
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> list[CQIAction]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    stmt = (scoped(select(CQIAction), CQIAction, tenant_id)
            .where(CQIAction.regulation_id == regulation_id).order_by(CQIAction.id))
    if term is not None:
        stmt = stmt.where(CQIAction.term == term)
    if status_filter is not None:
        stmt = stmt.where(CQIAction.status == status_filter)
    return list((await session.execute(stmt)).scalars().all())


@router.patch("/cqi/actions/{action_id}", response_model=CQIActionOut)
async def patch_action(action_id: int, body: CQIActionPatch,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       user: User = Depends(_staff)) -> CQIAction:
    action = await require_owned(session, CQIAction, action_id, tenant_id)
    if body.diagnosis is not None:
        action.diagnosis = body.diagnosis
    if body.action is not None:
        action.action = body.action
    if body.status is not None:
        if body.status not in (CQIStatus.APPROVED, CQIStatus.REJECTED):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                                "status must be 'approved' or 'rejected'")
        action.status = body.status
        action.approved_by = user.id
    await session.commit()
    await session.refresh(action)
    return action
