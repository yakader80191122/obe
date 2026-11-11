from app.engine.attainment import AttainmentParams, blend_direct_indirect, compute_indirect_level


def test_compute_indirect_level():
    # Empty scores
    level, pct = compute_indirect_level([])
    assert level is None
    assert pct is None

    # Scores: [5, 5, 5, 5] -> mean=5.0 -> 100% -> Level 3
    level, pct = compute_indirect_level([5, 5, 5, 5])
    assert level == 3.0
    assert pct == 100.0

    # Scores: [3, 3, 3, 3] -> mean=3.0 -> 60% -> Level 2
    level, pct = compute_indirect_level([3, 3, 3, 3])
    assert level == 2.0
    assert pct == 60.0

    # Scores: [2, 2, 2, 2] -> mean=2.0 -> 40% -> Level 0
    level, pct = compute_indirect_level([2, 2, 2, 2])
    assert level == 0.0
    assert pct == 40.0


def test_blend_direct_indirect():
    # Both None
    assert blend_direct_indirect(None, None) is None

    # Only Direct
    assert blend_direct_indirect(2.0, None) == 2.0

    # Only Indirect
    assert blend_direct_indirect(None, 3.0) == 3.0

    # Blended 80% Direct (2.0) + 20% Indirect (3.0)
    # (2.0 * 0.8 + 3.0 * 0.2) / 1.0 = (1.6 + 0.6) = 2.2
    blended = blend_direct_indirect(2.0, 3.0, direct_weight=0.8, indirect_weight=0.2)
    assert blended == 2.2


def test_indirect_custom_formulas():
    # linear_mean on 4-point Likert scale: mean 3.0 / 4.0 * 3.0 = 2.25
    p_lin = AttainmentParams(indirect_method="linear_mean", indirect_likert_max=4)
    lvl, pct = compute_indirect_level([4, 2], p_lin)
    assert pct == 75.0
    assert lvl == 2.25

    # threshold_pct_band: 3 of 4 scores >= 4 => 75% => Band Level 3 (>=70)
    p_pct = AttainmentParams(indirect_method="threshold_pct_band", indirect_likert_max=5, indirect_min_rating=4)
    lvl2, pct2 = compute_indirect_level([5, 4, 4, 2], p_pct)
    assert pct2 == 75.0
    assert lvl2 == 3.0
