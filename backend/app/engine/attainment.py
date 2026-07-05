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
    internal_weight: float = 0.2
    external_weight: float = 0.8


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


def po_rollup(contributions: list[COContribution]) -> float | None:
    """Weighted rollup of CO levels through a CO->PO/PSO correlation column."""
    denom = sum(c.weight for c in contributions)
    if denom <= 0:
        return None
    return sum(c.level * c.weight for c in contributions) / denom
