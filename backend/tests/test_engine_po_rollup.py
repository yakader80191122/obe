from app.engine import COContribution, po_rollup


def test_rollup_weighted_average():
    # (2*3 + 3*2 + 1*1) / (3+2+1) = 13/6
    contribs = [
        COContribution(co_id=1, level=2.0, weight=3),
        COContribution(co_id=2, level=3.0, weight=2),
        COContribution(co_id=3, level=1.0, weight=1),
    ]
    assert abs(po_rollup(contribs) - 13 / 6) < 1e-9


def test_rollup_single_co():
    assert po_rollup([COContribution(co_id=1, level=2.5, weight=2)]) == 2.5


def test_rollup_no_contributions_is_none():
    assert po_rollup([]) is None


def test_rollup_ignores_zero_only_when_weight_zero():
    # a level-0 CO still counts (pulls the average down); only empty list -> None
    assert po_rollup([COContribution(co_id=1, level=0.0, weight=3)]) == 0.0


def test_rollup_supports_nba_scaled_simple_and_credit_weighted_formulas():
    contribs = [
        COContribution(co_id=1, level=3.0, weight=1, course_credits=4.0),
        COContribution(co_id=2, level=2.0, weight=3, course_credits=2.0),
    ]
    # nba_scaled: mean of (3 * 1/3 = 1.0) and (2 * 3/3 = 2.0) => 1.5
    assert abs(po_rollup(contribs, formula="nba_scaled") - 1.5) < 1e-6
    # simple_avg: (3.0 + 2.0) / 2 => 2.5
    assert abs(po_rollup(contribs, formula="simple_avg") - 2.5) < 1e-6
    # credit_weighted: (3*1*4 + 2*3*2) / (1*4 + 3*2) = (12 + 12) / (4 + 6) = 2.4
    assert abs(po_rollup(contribs, formula="credit_weighted") - 2.4) < 1e-6
