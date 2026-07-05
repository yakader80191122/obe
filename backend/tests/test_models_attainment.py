import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.enums import AttainmentMethod
from app.models import AttainmentConfig


@pytest.mark.asyncio
async def test_config_defaults_and_read(session_factory, reg1):
    async with session_factory() as s:
        cfg = AttainmentConfig(regulation_id=reg1["regulation"], tenant_id=reg1["tenant"])
        s.add(cfg)
        await s.commit()
        await s.refresh(cfg)
    assert cfg.target_pct == 60.0
    assert cfg.method == AttainmentMethod.BAND
    assert (cfg.l1_min, cfg.l2_min, cfg.l3_min) == (50.0, 60.0, 70.0)
    assert (cfg.internal_weight, cfg.external_weight) == (0.2, 0.8)
    assert (cfg.direct_weight, cfg.indirect_weight) == (1.0, 0.0)


@pytest.mark.asyncio
async def test_config_one_per_regulation(session_factory, reg1):
    async with session_factory() as s:
        s.add(AttainmentConfig(regulation_id=reg1["regulation"], tenant_id=reg1["tenant"]))
        await s.commit()
    with pytest.raises(IntegrityError):
        async with session_factory() as s:
            s.add(AttainmentConfig(regulation_id=reg1["regulation"], tenant_id=reg1["tenant"]))
            await s.commit()


@pytest.mark.asyncio
async def test_config_band_order_constraint(session_factory, reg1):
    with pytest.raises(IntegrityError):
        async with session_factory() as s:
            s.add(AttainmentConfig(regulation_id=reg1["regulation"], tenant_id=reg1["tenant"],
                                   l1_min=70.0, l2_min=60.0, l3_min=50.0))  # inverted
            await s.commit()
