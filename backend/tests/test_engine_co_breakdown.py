from app.engine import COInput, COBreakdown, QuestionStat, QuestionInput, co_breakdown


def test_breakdown_per_question_clearing_and_bloom():
    # Q1 (K3, max10): 8,6,3 -> %80,60,30 -> clear>=60: 2/3 = 66.7%
    # Q2 (K4, max10): 4,3,2 -> %40,30,20 -> 0/3 = 0%
    co = COInput(co_id=7, questions=[
        QuestionInput(1, 10.0, False, {1: 8, 2: 6, 3: 3}, bloom="k3"),
        QuestionInput(2, 10.0, True, {1: 4, 2: 3, 3: 2}, bloom="k4"),
    ])
    bd = co_breakdown(co)
    assert isinstance(bd, COBreakdown) and bd.co_id == 7
    q1 = next(q for q in bd.questions if q.question_id == 1)
    assert isinstance(q1, QuestionStat)
    assert round(q1.clearing_pct, 1) == 66.7 and q1.bloom == "k3" and q1.n_students == 3
    q2 = next(q for q in bd.questions if q.question_id == 2)
    assert q2.clearing_pct == 0.0 and q2.is_external is True
    assert round(bd.by_bloom["k3"], 1) == 66.7
    assert bd.by_bloom["k4"] == 0.0


def test_breakdown_averages_bloom_across_questions():
    # two K3 questions: clearing 100% and 0% -> mean 50%
    co = COInput(co_id=1, questions=[
        QuestionInput(1, 10.0, False, {1: 10, 2: 9}, bloom="k3"),
        QuestionInput(2, 10.0, False, {1: 1, 2: 2}, bloom="k3"),
    ])
    bd = co_breakdown(co)
    assert bd.by_bloom["k3"] == 50.0


def test_breakdown_empty_co():
    bd = co_breakdown(COInput(co_id=1, questions=[]))
    assert bd.questions == [] and bd.by_bloom == {}


def test_breakdown_question_with_no_marks_is_zero_cohort():
    bd = co_breakdown(COInput(co_id=1, questions=[QuestionInput(1, 10.0, False, {}, bloom="k1")]))
    q = bd.questions[0]
    assert q.n_students == 0 and q.clearing_pct == 0.0
