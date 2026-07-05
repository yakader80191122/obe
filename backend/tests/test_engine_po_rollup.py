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
