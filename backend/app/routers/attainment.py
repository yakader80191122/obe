from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import AttainmentConfig, Regulation
from app.schemas.attainment import AttainmentConfigIn, AttainmentConfigOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["attainment"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)
_config_writer = require_roles(Role.IQAC)


async def _config_for_regulation(session, tenant_id: int, regulation_id: int) -> AttainmentConfig | None:
    return (await session.execute(
        scoped(select(AttainmentConfig), AttainmentConfig, tenant_id)
        .where(AttainmentConfig.regulation_id == regulation_id)
    )).scalar_one_or_none()


@router.get("/regulations/{regulation_id}/attainment-config", response_model=AttainmentConfigOut)
async def get_config(regulation_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> AttainmentConfigOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    cfg = await _config_for_regulation(session, tenant_id, regulation_id)
    if cfg is None:
        return AttainmentConfigOut(regulation_id=regulation_id, **AttainmentConfigIn().model_dump())
    return AttainmentConfigOut.model_validate(cfg)


@router.put("/regulations/{regulation_id}/attainment-config", response_model=AttainmentConfigOut)
async def put_config(regulation_id: int, body: AttainmentConfigIn,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_config_writer)) -> AttainmentConfigOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    cfg = await _config_for_regulation(session, tenant_id, regulation_id)
    if cfg is None:
        cfg = AttainmentConfig(regulation_id=regulation_id, tenant_id=tenant_id, **body.model_dump())
        session.add(cfg)
    else:
        for key, val in body.model_dump().items():
            setattr(cfg, key, val)
    await session.commit()
    await session.refresh(cfg)
    return AttainmentConfigOut.model_validate(cfg)
