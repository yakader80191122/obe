from dataclasses import replace

from app.engine import COInput, COResult, DEFAULT_PARAMS, QuestionInput, co_attainment, pct_to_level


def test_pct_to_level_bands():
    p = DEFAULT_PARAMS
    assert pct_to_level(70.0, p) == 3
    assert pct_to_level(69.9, p) == 2
    assert pct_to_level(60.0, p) == 2
    assert pct_to_level(50.0, p) == 1
    assert pct_to_level(49.9, p) == 0


def test_band_golden_internal_and_external_blend():
    # internal: 1 Q max 10; s1=8,s2=6,s3=3 -> %=80,60,30 ; target 60 -> 2/3 clear = 66.7% -> L2
    # external: 1 Q max 10; s1=9,s2=7,s3=5 -> %=90,70,50 ; 2/3 clear = 66.7% -> L2
    co = COInput(co_id=1, questions=[
        QuestionInput(1, 10.0, False, {1: 8, 2: 6, 3: 3}),
        QuestionInput(2, 10.0, True, {1: 9, 2: 7, 3: 5}),
    ])
    r = co_attainment(co)
    assert r.internal_level == 2.0
    assert r.external_level == 2.0
    assert r.level == 2.0  # 0.2*2 + 0.8*2
    assert r.students_internal == 3 and r.students_external == 3


def test_band_blend_differs_internal_vs_external():
    # internal all clear -> L3 ; external all fail -> L0 ; blend = 0.2*3 + 0.8*0 = 0.6
    co = COInput(co_id=1, questions=[
        QuestionInput(1, 10.0, False, {1: 10, 2: 9, 3: 8}),
        QuestionInput(2, 10.0, True, {1: 1, 2: 2, 3: 3}),
    ])
    r = co_attainment(co)
    assert r.internal_level == 3.0 and r.external_level == 0.0
    assert abs(r.level - 0.6) < 1e-9


def test_multi_question_co_sums_per_student():
    # two internal Qs max 10 each (group max 20); s1 total=15 (75%), s2 total=10 (50%)
    # target 60 -> only s1 clears = 50% -> L1
    co = COInput(co_id=1, questions=[
        QuestionInput(1, 10.0, False, {1: 8, 2: 5}),
        QuestionInput(2, 10.0, False, {1: 7, 2: 5}),
    ])
    r = co_attainment(co)
    assert r.internal_level == 1.0
    assert r.external_level is None
    assert r.level == 1.0  # only side present -> full weight


def test_missing_mark_counts_as_zero():
    # s2 missing on Q2 -> total 5/20 = 25% ; s1 15/20=75% ; target 60 -> 1/2 = 50% -> L1
    co = COInput(co_id=1, questions=[
        QuestionInput(1, 10.0, False, {1: 8, 2: 5}),
        QuestionInput(2, 10.0, False, {1: 7}),
    ])
    r = co_attainment(co)
    assert r.internal_level == 1.0


def test_all_below_target_is_l0():
    co = COInput(co_id=1, questions=[QuestionInput(1, 10.0, True, {1: 4, 2: 3, 3: 5})])
    r = co_attainment(co)
    assert r.external_level == 0.0 and r.level == 0.0


def test_single_student_single_question():
    co = COInput(co_id=1, questions=[QuestionInput(1, 10.0, True, {1: 9})])
    r = co_attainment(co)
    assert r.external_level == 3.0  # 100% clear
    assert r.students_external == 1


def test_empty_co_has_no_level():
    r = co_attainment(COInput(co_id=1, questions=[]))
    assert r.level is None
    assert r.internal_level is None and r.external_level is None
    assert isinstance(r, COResult)


def test_no_marks_group_has_no_level():
    co = COInput(co_id=1, questions=[QuestionInput(1, 10.0, True, {})])
    r = co_attainment(co)
    assert r.external_level is None and r.level is None


def test_average_method_uses_class_mean_percent():
    # internal Q max 10; s1=8,s2=6,s3=4 -> %=80,60,40 ; mean=60 -> L2
    params = replace(DEFAULT_PARAMS, method="average")
    co = COInput(co_id=1, questions=[QuestionInput(1, 10.0, False, {1: 8, 2: 6, 3: 4})])
    r = co_attainment(co, params)
    assert r.internal_pct == 60.0
    assert r.internal_level == 2.0


def test_average_differs_from_band_on_same_data():
    # %=95,20,20 : band -> 1/3 clear=33% -> L0 ; average -> mean 45% -> L0 too; pick data that diverges
    # %=95,55,55 : band target60 -> 1/3=33% -> L0 ; average mean=68.3% -> L2
    band = co_attainment(
        COInput(1, [QuestionInput(1, 100.0, True, {1: 95, 2: 55, 3: 55})]), DEFAULT_PARAMS)
    avg = co_attainment(
        COInput(1, [QuestionInput(1, 100.0, True, {1: 95, 2: 55, 3: 55})]),
        replace(DEFAULT_PARAMS, method="average"))
    assert band.external_level == 0.0
    assert avg.external_level == 2.0


def test_blend_exact_no_float_artifact():
    # both groups all-clear -> level 3; default 0.2/0.8 weights must give EXACTLY 3.0,
    # not 3.0000000000000004 (audit-defensibility: raw level is a contract surface).
    co = COInput(co_id=1, questions=[
        QuestionInput(1, 10.0, False, {1: 10, 2: 9, 3: 8}),
        QuestionInput(2, 10.0, True, {1: 10, 2: 9, 3: 8}),
    ])
    r = co_attainment(co)
    assert r.internal_level == 3.0 and r.external_level == 3.0
    assert r.level == 3.0            # exact equality — no floating-point tail
    assert type(r.level) is float


def test_continuous_scale_computes_proportional_direct_level():
    # 2 of 3 clear >= 60% -> 66.6667% ; continuous = 3.0 * 66.6667 / 100 = 2.0
    # 1 of 4 clear >= 60% -> 25% -> continuous = 0.75 (discrete would be 0.0)
    params = replace(DEFAULT_PARAMS, direct_scale="continuous")
    co = COInput(co_id=1, questions=[QuestionInput(1, 10.0, False, {1: 8, 2: 4, 3: 4, 4: 4})])
    r = co_attainment(co, params)
    assert r.internal_pct == 25.0
    assert r.internal_level == 0.75
    assert r.level == 0.75
