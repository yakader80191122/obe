"""Pure, zero-I/O attainment calculations — the auditable core (spec §5).

No DB, no network, no logging, no clock. Inputs and outputs are frozen
dataclasses; the service layer maps ORM rows into these inputs. Keeping this
module side-effect-free is what makes attainment numbers reproducible and
audit-defensible — the LLM never does this arithmetic.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class QuestionInput:
    question_id: int
    max_marks: float
    is_external: bool                 # True iff the assessment kind is END_SEM
    student_marks: dict[int, float]   # student_id -> marks scored on this question
    bloom: str | None = None          # Bloom level tag (e.g. "k3"); inert to co_attainment


@dataclass(frozen=True)
class COInput:
    co_id: int
    questions: list[QuestionInput]


@dataclass(frozen=True)
class AttainmentParams:
    target_pct: float = 60.0          # a student "clears" a group at >= this % of group max
    l1_min: float = 50.0              # metric-% -> level band thresholds
    l2_min: float = 60.0
    l3_min: float = 70.0
    method: str = "band"              # "band" | "average"
    direct_scale: str = "discrete"    # "discrete" (0/1/2/3 steps) | "continuous" (0.00-3.00 linear)
    internal_weight: float = 0.2
    external_weight: float = 0.8
    po_formula: str = "weighted_avg"  # "weighted_avg" | "nba_scaled" | "simple_avg" | "credit_weighted"
    indirect_method: str = "band_mean"  # "band_mean" | "linear_mean" | "threshold_pct_band"
    indirect_likert_max: int = 5
    indirect_min_rating: int = 4


DEFAULT_PARAMS = AttainmentParams()


@dataclass(frozen=True)
class COResult:
    co_id: int
    level: float | None               # blended 0.0-3.0; None when the CO has no data
    internal_level: float | None
    external_level: float | None
    internal_pct: float | None        # band: % students clearing; average: class mean %
    external_pct: float | None
    students_internal: int
    students_external: int


def pct_to_level(pct: float, params: AttainmentParams) -> int:
    if pct >= params.l3_min:
        return 3
    if pct >= params.l2_min:
        return 2
    if pct >= params.l1_min:
        return 1
    return 0


def _group_metric(
    questions: list[QuestionInput], params: AttainmentParams
) -> tuple[float, float, int] | None:
    """Return (level, metric_pct, n_students) for one group, or None if no data."""
    group_max = sum(q.max_marks for q in questions)
    if group_max <= 0:
        return None
    students: set[int] = set()
    for q in questions:
        students.update(q.student_marks)
    if not students:
        return None
    pcts = [
        100.0 * sum(q.student_marks.get(sid, 0.0) for q in questions) / group_max
        for sid in students
    ]
    if params.method == "average":
        metric = sum(pcts) / len(pcts)
    else:  # band
        metric = 100.0 * sum(1 for p in pcts if p >= params.target_pct) / len(pcts)
    metric = round(metric, 6)
    if params.direct_scale == "continuous":
        lvl = round(min(3.0, max(0.0, 3.0 * metric / 100.0)), 4)
        return lvl, metric, len(students)
    return float(pct_to_level(metric, params)), metric, len(students)


def _blend(internal: float | None, external: float | None, params: AttainmentParams) -> float | None:
    iw, ew = params.internal_weight, params.external_weight
    if internal is None and external is None:
        return None
    if internal is None:
        return external
    if external is None:
        return internal
    total = iw + ew
    if total <= 0:
        return None
    return round((iw * internal + ew * external) / total, 6)


def co_attainment(co: COInput, params: AttainmentParams = DEFAULT_PARAMS) -> COResult:
    internal = _group_metric([q for q in co.questions if not q.is_external], params)
    external = _group_metric([q for q in co.questions if q.is_external], params)
    return COResult(
        co_id=co.co_id,
        level=_blend(internal[0] if internal else None,
                     external[0] if external else None, params),
        internal_level=internal[0] if internal else None,
        external_level=external[0] if external else None,
        internal_pct=internal[1] if internal else None,
        external_pct=external[1] if external else None,
        students_internal=internal[2] if internal else 0,
        students_external=external[2] if external else 0,
    )


@dataclass(frozen=True)
class COContribution:
    co_id: int
    level: float
    weight: int
    course_credits: float = 1.0


def po_rollup(contributions: list[COContribution], formula: str = "weighted_avg") -> float | None:
    """Rollup of CO levels into a PO/PSO according to the selected formula."""
    if not contributions:
        return None
    if formula == "simple_avg":
        return round(sum(c.level for c in contributions) / len(contributions), 6)
    if formula == "nba_scaled":
        return round(sum(c.level * (c.weight / 3.0) for c in contributions) / len(contributions), 6)
    if formula == "credit_weighted":
        denom_cw = sum(c.weight * max(c.course_credits, 0.0) for c in contributions)
        if denom_cw > 0:
            return round(
                sum(c.level * c.weight * max(c.course_credits, 0.0) for c in contributions) / denom_cw,
                6,
            )
    denom = sum(c.weight for c in contributions)
    if denom <= 0:
        return None
    return sum(c.level * c.weight for c in contributions) / denom


def peo_rollup(po_levels: list[float]) -> float | None:
    """Rollup of mapped PO levels into PEO direct attainment."""
    valid = [lvl for lvl in po_levels if lvl is not None]
    if not valid:
        return None
    return round(sum(valid) / len(valid), 6)


@dataclass(frozen=True)
class QuestionStat:
    question_id: int
    bloom: str | None
    is_external: bool
    max_marks: float
    clearing_pct: float               # % of this question's cohort scoring >= target_pct of max
    n_students: int


@dataclass(frozen=True)
class COBreakdown:
    co_id: int
    questions: list[QuestionStat]
    by_bloom: dict[str, float]        # bloom -> mean clearing_pct across its questions


def _question_clearing(q: QuestionInput, params: AttainmentParams) -> tuple[float, int]:
    """(% of the question's cohort clearing target_pct of its max, cohort size)."""
    if q.max_marks <= 0 or not q.student_marks:
        return 0.0, len(q.student_marks)
    cleared = sum(1 for m in q.student_marks.values()
                  if 100.0 * m / q.max_marks >= params.target_pct)
    return round(100.0 * cleared / len(q.student_marks), 6), len(q.student_marks)


def co_breakdown(co: COInput, params: AttainmentParams = DEFAULT_PARAMS) -> COBreakdown:
    stats: list[QuestionStat] = []
    bloom_acc: dict[str, list[float]] = {}
    for q in co.questions:
        pct, n = _question_clearing(q, params)
        stats.append(QuestionStat(question_id=q.question_id, bloom=q.bloom,
                                  is_external=q.is_external, max_marks=q.max_marks,
                                  clearing_pct=pct, n_students=n))
        if q.bloom is not None:
            bloom_acc.setdefault(q.bloom, []).append(pct)
    by_bloom = {b: round(sum(v) / len(v), 6) for b, v in bloom_acc.items()}
    return COBreakdown(co_id=co.co_id, questions=stats, by_bloom=by_bloom)


def compute_indirect_level(scores: list[int], params: AttainmentParams = DEFAULT_PARAMS) -> tuple[float | None, float | None]:
    """Compute (level, metric_pct) from survey Likert ratings using configured indirect formula."""
    if not scores:
        return None, None
    likert_max = max(float(params.indirect_likert_max or 5), 1.0)
    if params.indirect_method == "threshold_pct_band":
        satisfied = sum(1 for s in scores if s >= params.indirect_min_rating)
        metric_pct = round(100.0 * satisfied / len(scores), 6)
        level = float(pct_to_level(metric_pct, params))
        return level, metric_pct
    mean_score = sum(scores) / len(scores)
    metric_pct = round((mean_score / likert_max) * 100.0, 6)
    if params.indirect_method == "linear_mean":
        level = round(min(3.0, max(0.0, (mean_score / likert_max) * 3.0)), 4)
        return level, metric_pct
    level = float(pct_to_level(metric_pct, params))
    return level, metric_pct


def blend_direct_indirect(
    direct_level: float | None,
    indirect_level: float | None,
    direct_weight: float = 1.0,
    indirect_weight: float = 0.0,
) -> float | None:
    """Blend direct attainment level and indirect attainment level according to weights."""
    if direct_level is None and indirect_level is None:
        return None
    if direct_level is None:
        return indirect_level
    if indirect_level is None:
        return direct_level
    total_w = direct_weight + indirect_weight
    if total_w <= 0:
        return None
    return round(((direct_level * direct_weight) + (indirect_level * indirect_weight)) / total_w, 6)

