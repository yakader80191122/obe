import pytest
from sqlalchemy.exc import IntegrityError

from app.enums import CQIStatus, CQITargetKind
from app.models import AttainmentConfig, CQIAction


@pytest.mark.asyncio
async def test_cqi_action_defaults(session_factory, reg1):
    async with session_factory() as s:
        a = CQIAction(regulation_id=reg1["regulation"], term="2024-ODD",
                      target_kind=CQITargetKind.CO, target_id=1, target_code="CO2",
                      course_id=None, observed_level=1.0, target_level=2.0,
                      diagnosis="d", action="a", status=CQIStatus.DRAFT,
                      tenant_id=reg1["tenant"])
        s.add(a)
        await s.commit()
        await s.refresh(a)
    assert a.status == CQIStatus.DRAFT
    assert a.provider is None and a.approved_by is None


@pytest.mark.asyncio
async def test_cqi_action_unique_per_gap_term(session_factory, reg1):
    kw = dict(regulation_id=reg1["regulation"], term="T", target_kind=CQITargetKind.CO,
              target_id=1, target_code="CO1", observed_level=1.0, target_level=2.0,
              diagnosis="d", action="a", status=CQIStatus.DRAFT, tenant_id=reg1["tenant"])
    async with session_factory() as s:
        s.add(CQIAction(**kw))
        await s.commit()
    with pytest.raises(IntegrityError):
        async with session_factory() as s:
            s.add(CQIAction(**kw))
            await s.commit()


@pytest.mark.asyncio
async def test_attainment_config_has_target_level_default(session_factory, reg1):
    async with session_factory() as s:
        cfg = AttainmentConfig(regulation_id=reg1["regulation"], tenant_id=reg1["tenant"])
        s.add(cfg)
        await s.commit()
        await s.refresh(cfg)
    assert cfg.target_level == 2.0
