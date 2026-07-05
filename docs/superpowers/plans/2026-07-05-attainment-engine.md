# Attainment Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the stored `Mark` rows into audit-defensible CO attainment levels and PO/PSO rollups, driven by a per-regulation `AttainmentConfig`, exposed through read APIs and a dashboard — with the arithmetic living in **pure, zero-I/O Python functions**.

**Architecture:** Three clean layers. (1) `app/engine/` — pure functions (`co_attainment`, `po_rollup`) over plain dataclasses; no DB, no logging, no I/O — the auditable core, unit-tested with hand-computed fixtures. (2) `app/services/attainment.py` — maps ORM rows (`Question` + `Assessment.kind`, `Mark`, `COPOMap`/`COPSOMap`, `AttainmentConfig`) into engine inputs and calls the engine. (3) `app/routers/attainment.py` — thin routes for config CRUD and computed reads, following the exact `courses.py`/`mappings.py` patterns. The frontend adds a course CO-attainment dashboard and a regulation PO/PSO rollup view.

**Tech Stack:** Python 3.12, FastAPI, SQLAlchemy 2 (async, asyncpg), Alembic, Pydantic v2, pytest + pytest-asyncio + httpx (SQLite in-memory for tests); Next.js 16 (App Router) + React 19 + TypeScript + Tailwind + Vitest/Testing Library. Same toolchain as Plans 1–3 — extend, don't re-scaffold.

## Global Constraints

- Python **3.12+**, Node **20+**, Postgres **16+** (`postgres:16-alpine`), Docker Compose v2 — DAK dependency floor (carried from Plan 1).
- Multi-tenancy: shared DB, shared schema, **`tenant_id` (college id) on every tenant-owned table** via `TenantMixin`; every tenant-scoped query goes through `scoped(stmt, Model, tenant_id)`. Super Admin is the only cross-tenant role and has **no** tenant scope (`get_tenant_id` raises 403 for it). Only IQAC / HOD / FACULTY reach these routes.
- **The engine does zero I/O.** No SQLAlchemy, no `session`, no logging, no `datetime`, no file access inside `app/engine/`. Inputs and outputs are frozen dataclasses. This is what makes attainment reproducible and audit-defensible (spec §5). The LLM (Plan 5) never does arithmetic.
- **Attainment defaults (spec §5.1):** per-CO target = **60%** of max; level bands map the metric-% → level: **≥70 → L3, ≥60 → L2, ≥50 → L1, else L0**; internal/external blend = **20% internal / 80% end-sem**; method default = **band** (alternate `average`). Direct/indirect blend = **100% direct** in MVP (config carries the knob; indirect unused).
- **Cohort rule (documented MVP decision):** for a CO, the evaluated cohort is the **union of students who have at least one `Mark` on any question tagged to that CO**, split into the internal group and the external group independently. A student in a group who is missing a mark on one of that group's questions scores **0** for that question. Enrolled-but-never-marked students are excluded. This keeps the engine pure and deterministic and avoids coupling it to enrollment.
- Observability baseline already wired (Plan 1): structured JSON logs, `/healthz` + `/readyz`. No new infra.
- No billing / no currency. No Anthropic/Claude (not used in this plan).
- File-size soft caps (DAK): function 50 lines, route/service module 400, model/schema module ~200, aggregator (`main.py`) 200. Split by responsibility when approached.
- TDD: every behavior gets a failing test first. One commit per task minimum. Follow the **exact** patterns already in `backend/app/routers/courses.py` and `backend/app/routers/mappings.py` (thin router, `require_roles`, `get_tenant_id`, `scoped`, `require_owned` parent re-fetch).
- **Windows gotcha (from Plan 3):** stale uvicorn procs squat port 8000 (Errno 10048) and silently serve OLD code — kill by PID from `netstat -ano | findstr :8000` before live-verifying, or use another port. Not relevant to the pytest suite (in-memory SQLite).

**Role note:** Per spec §2, **IQAC sets regulation config** → `PUT attainment-config` is `Role.IQAC` only. Reading config and reading computed attainment is available to `Role.IQAC` + `Role.HOD` + `Role.FACULTY` (everyone reviews attainment).

---

## File Structure

```
backend/
  app/
    enums.py                          # MODIFY: add AttainmentMethod
    engine/
      __init__.py                     # CREATE: re-export the engine surface
      attainment.py                   # CREATE: pure dataclasses + co_attainment + po_rollup
    models/
      __init__.py                     # MODIFY: register AttainmentConfig
      attainment.py                   # CREATE: AttainmentConfig model
    schemas/
      attainment.py                   # CREATE: config + CO/PO attainment schemas
    services/
      __init__.py                     # CREATE
      attainment.py                   # CREATE: ORM -> engine mapping (compute_course_co, compute_po)
    routers/
      attainment.py                   # CREATE: config get/put + CO/PO read endpoints
    main.py                           # MODIFY: include attainment router
    alembic/versions/                 # one new autogenerated migration
  scripts/
    seed_demo.py                      # MODIFY: add an END_SEM assessment + more marks so attainment is non-trivial
  tests/
    test_engine_co_attainment.py      # CREATE: pure unit tests (no HTTP, no DB)
    test_engine_po_rollup.py          # CREATE: pure unit tests
    test_models_attainment.py         # CREATE: AttainmentConfig model + constraints
    test_attainment_config.py         # CREATE: config API (defaults, upsert, validation, roles, cross-tenant)
    test_attainment.py                # CREATE: end-to-end compute + PO rollup + cross-tenant isolation
frontend/
  lib/api.ts                          # MODIFY: attainment config + compute calls
  components/AttainmentTable.tsx       # CREATE: pure CO-attainment table (level badges)
  components/AttainmentTable.test.tsx  # CREATE: Vitest render test
  app/courses/[id]/attainment/page.tsx        # CREATE: course CO-attainment dashboard
  app/regulations/[id]/attainment/page.tsx    # CREATE: regulation PO/PSO rollup
```

---

### Task 1: `AttainmentMethod` enum + `AttainmentConfig` model + migration

**Files:**
- Modify: `backend/app/enums.py`, `backend/app/models/__init__.py`
- Create: `backend/app/models/attainment.py`
- Test: `backend/tests/test_models_attainment.py`
- Migration: `backend/alembic/versions/` (autogenerated)

**Interfaces:**
- Consumes: `Base, TenantMixin, TimestampMixin` from `app.models.base`; `regulations.id`.
- Produces: `AttainmentMethod` (enum: `BAND="band"`, `AVERAGE="average"`); `AttainmentConfig` model with columns `regulation_id:int` (unique), `target_pct:float`, `method:AttainmentMethod`, `l1_min:float`, `l2_min:float`, `l3_min:float`, `internal_weight:float`, `external_weight:float`, `direct_weight:float`, `indirect_weight:float`.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/test_models_attainment.py`:

```python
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_models_attainment.py -v`
Expected: FAIL — `ImportError: cannot import name 'AttainmentMethod'` / `AttainmentConfig`.

- [ ] **Step 3: Add the enum**

In `backend/app/enums.py`, append:

```python
class AttainmentMethod(str, enum.Enum):
    BAND = "band"
    AVERAGE = "average"
```

- [ ] **Step 4: Create the model**

Create `backend/app/models/attainment.py`:

```python
from sqlalchemy import CheckConstraint, Enum as SAEnum, Float, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.enums import AttainmentMethod
from app.models.base import Base, TenantMixin, TimestampMixin


class AttainmentConfig(Base, TenantMixin, TimestampMixin):
    __tablename__ = "attainment_configs"
    __table_args__ = (
        UniqueConstraint("regulation_id", name="uq_attainment_config_regulation"),
        CheckConstraint("target_pct >= 0 AND target_pct <= 100", name="ck_atc_target"),
        CheckConstraint("l1_min >= 0 AND l3_min <= 100", name="ck_atc_band_range"),
        CheckConstraint("l1_min <= l2_min AND l2_min <= l3_min", name="ck_atc_band_order"),
        CheckConstraint(
            "internal_weight >= 0 AND external_weight >= 0 "
            "AND direct_weight >= 0 AND indirect_weight >= 0",
            name="ck_atc_weights",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    target_pct: Mapped[float] = mapped_column(Float, default=60.0)
    method: Mapped[AttainmentMethod] = mapped_column(
        SAEnum(AttainmentMethod, name="attainment_method"), default=AttainmentMethod.BAND
    )
    l1_min: Mapped[float] = mapped_column(Float, default=50.0)
    l2_min: Mapped[float] = mapped_column(Float, default=60.0)
    l3_min: Mapped[float] = mapped_column(Float, default=70.0)
    internal_weight: Mapped[float] = mapped_column(Float, default=0.2)
    external_weight: Mapped[float] = mapped_column(Float, default=0.8)
    direct_weight: Mapped[float] = mapped_column(Float, default=1.0)
    indirect_weight: Mapped[float] = mapped_column(Float, default=0.0)
```

Then register it in `backend/app/models/__init__.py`: add the import line and `__all__` entry.

```python
from app.models.attainment import AttainmentConfig
```

Add `"AttainmentConfig",` to `__all__` (place it after the assessment group).

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_models_attainment.py -v`
Expected: PASS (all 3).

- [ ] **Step 6: Generate + sanity-check the migration**

Ensure Postgres is up and at head, then autogenerate:

Run: `cd backend && .venv/Scripts/python -m alembic revision --autogenerate -m "attainment_config table + attainment_method enum"`
Then open the new file in `alembic/versions/` and confirm it: creates the `attainment_method` PG enum, creates `attainment_configs` with all columns + the four CHECK constraints + the unique constraint, and `downgrade()` drops the table **and** the enum type (`sa.Enum(name="attainment_method").drop(op.get_bind())`). Add the enum drop manually if autogenerate omitted it (Plan 1/2 precedent).

Run: `cd backend && .venv/Scripts/python -m alembic upgrade head && .venv/Scripts/python -m alembic downgrade -1 && .venv/Scripts/python -m alembic upgrade head`
Expected: clean up/down/up with no errors.

- [ ] **Step 7: Commit**

```bash
git add backend/app/enums.py backend/app/models/attainment.py backend/app/models/__init__.py backend/alembic/versions backend/tests/test_models_attainment.py
git commit -m "feat: AttainmentConfig model + attainment_method enum + migration"
```

---

### Task 2: Pure engine — `co_attainment` (band method + internal/external blend)

**Files:**
- Create: `backend/app/engine/__init__.py`, `backend/app/engine/attainment.py`
- Test: `backend/tests/test_engine_co_attainment.py`

**Interfaces:**
- Consumes: nothing (stdlib only — `dataclasses`).
- Produces (imported by Tasks 3, 4, 6):
  - `QuestionInput(question_id:int, max_marks:float, is_external:bool, student_marks:dict[int,float])`
  - `COInput(co_id:int, questions:list[QuestionInput])`
  - `AttainmentParams(target_pct=60.0, l1_min=50.0, l2_min=60.0, l3_min=70.0, method="band", internal_weight=0.2, external_weight=0.8)` + `DEFAULT_PARAMS = AttainmentParams()`
  - `COResult(co_id:int, level:float|None, internal_level:float|None, external_level:float|None, internal_pct:float|None, external_pct:float|None, students_internal:int, students_external:int)`
  - `pct_to_level(pct:float, params:AttainmentParams) -> int`
  - `co_attainment(co:COInput, params:AttainmentParams=DEFAULT_PARAMS) -> COResult`

- [ ] **Step 1: Write the failing test**

Create `backend/tests/test_engine_co_attainment.py`:

```python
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_engine_co_attainment.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app.engine'`.

- [ ] **Step 3: Write the engine**

Create `backend/app/engine/attainment.py`:

```python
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
    return (iw * internal + ew * external) / total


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
```

Create `backend/app/engine/__init__.py`:

```python
from app.engine.attainment import (
    AttainmentParams, COInput, COResult, DEFAULT_PARAMS, QuestionInput,
    co_attainment, pct_to_level,
)

__all__ = [
    "AttainmentParams", "COInput", "COResult", "DEFAULT_PARAMS", "QuestionInput",
    "co_attainment", "pct_to_level",
]
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_engine_co_attainment.py -v`
Expected: PASS (all 9).

- [ ] **Step 5: Commit**

```bash
git add backend/app/engine backend/tests/test_engine_co_attainment.py
git commit -m "feat: pure co_attainment engine (band method + internal/external blend)"
```

---

### Task 3: Pure engine — `average` method

**Files:**
- Modify: `backend/app/engine/attainment.py` (already handles `method == "average"` in `_group_metric`; this task proves it and re-exports the enum-agnostic string contract)
- Test: `backend/tests/test_engine_co_attainment.py` (append)

**Interfaces:**
- Consumes: `AttainmentParams.method` string (`"average"`), the same `co_attainment` surface from Task 2.
- Produces: no new symbols; confirms the `average` branch: metric = mean of per-student CO-%, mapped to a level via the same band thresholds.

- [ ] **Step 1: Write the failing test**

Append to `backend/tests/test_engine_co_attainment.py`:

```python
from dataclasses import replace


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
```

- [ ] **Step 2: Run test to verify it fails or passes**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_engine_co_attainment.py -k average -v`
Expected: These should PASS immediately if Task 2's `_group_metric` already branches on `"average"`. If they fail, the branch is wrong — fix `_group_metric` so the `average` path computes `sum(pcts)/len(pcts)`. (This task exists as an explicit review gate for the alternate method — spec §5.1.)

- [ ] **Step 3: Confirm implementation**

No new code expected beyond Task 2. If a fix was needed, it is the two-line `if params.method == "average":` branch in `_group_metric`.

- [ ] **Step 4: Run the full engine CO test file**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_engine_co_attainment.py -v`
Expected: PASS (all, now 11).

- [ ] **Step 5: Commit**

```bash
git add backend/tests/test_engine_co_attainment.py backend/app/engine/attainment.py
git commit -m "test: prove average-% CO attainment method (spec §5.1 alternate)"
```

---

### Task 4: Pure engine — `po_rollup`

**Files:**
- Modify: `backend/app/engine/attainment.py`, `backend/app/engine/__init__.py`
- Test: `backend/tests/test_engine_po_rollup.py`

**Interfaces:**
- Consumes: nothing new.
- Produces (imported by Task 6):
  - `COContribution(co_id:int, level:float, weight:int)`
  - `po_rollup(contributions:list[COContribution]) -> float | None` — `Σ(level×weight)/Σ(weight)`, `None` when `Σweight <= 0` (spec §5.2).

- [ ] **Step 1: Write the failing test**

Create `backend/tests/test_engine_po_rollup.py`:

```python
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_engine_po_rollup.py -v`
Expected: FAIL — `ImportError: cannot import name 'COContribution'`.

- [ ] **Step 3: Add `COContribution` + `po_rollup`**

Append to `backend/app/engine/attainment.py`:

```python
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
```

Add `COContribution` and `po_rollup` to both the import and `__all__` in `backend/app/engine/__init__.py`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_engine_po_rollup.py -v`
Expected: PASS (all 4).

- [ ] **Step 5: Commit**

```bash
git add backend/app/engine backend/tests/test_engine_po_rollup.py
git commit -m "feat: pure po_rollup engine (weighted CO-level rollup, spec §5.2)"
```

---

### Task 5: Attainment config schemas + config router (get-with-defaults / put-upsert)

**Files:**
- Create: `backend/app/schemas/attainment.py`, `backend/app/routers/attainment.py`
- Modify: `backend/app/main.py` (include the router)
- Test: `backend/tests/test_attainment_config.py`

**Interfaces:**
- Consumes: `AttainmentConfig`, `AttainmentMethod`, `Regulation`; `get_tenant_id`, `require_owned`, `require_roles`, `scoped`.
- Produces (imported by Task 6): `AttainmentConfigIn`, `AttainmentConfigOut`; router symbol `router` (mounted in `main.py`); a private `_config_for_regulation(session, tenant_id, regulation_id)` — **do not** duplicate this in Task 6; import it from the service instead (Task 6 owns the canonical copy). For this task, define the helper inline in the router.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/test_attainment_config.py`:

```python
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_get_config_returns_defaults_when_unset(client, reg1):
    await login(client, "iqac@alpha.edu")
    r = await client.get(f"/regulations/{reg1['regulation']}/attainment-config")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["regulation_id"] == reg1["regulation"]
    assert body["target_pct"] == 60.0
    assert body["method"] == "band"
    assert body["l3_min"] == 70.0


@pytest.mark.asyncio
async def test_put_creates_then_updates(client, reg1):
    await login(client, "iqac@alpha.edu")
    url = f"/regulations/{reg1['regulation']}/attainment-config"
    r = await client.put(url, json={"target_pct": 55, "method": "average", "l1_min": 40,
                                    "l2_min": 55, "l3_min": 75, "internal_weight": 0.3,
                                    "external_weight": 0.7, "direct_weight": 1.0,
                                    "indirect_weight": 0.0})
    assert r.status_code == 200, r.text
    assert r.json()["method"] == "average"
    # second PUT updates in place (no duplicate row)
    r2 = await client.put(url, json={**r.json(), "target_pct": 65})
    assert r2.status_code == 200
    assert r2.json()["target_pct"] == 65.0
    r3 = await client.get(url)
    assert r3.json()["target_pct"] == 65.0


@pytest.mark.asyncio
async def test_put_rejects_inverted_bands(client, reg1):
    await login(client, "iqac@alpha.edu")
    r = await client.put(f"/regulations/{reg1['regulation']}/attainment-config",
                         json={"l1_min": 70, "l2_min": 60, "l3_min": 50})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_config_cross_tenant_404(client, reg1, session_factory, seed):
    # tenant 2 (Beta) cannot touch tenant 1's regulation
    await login(client, "iqac@beta.edu")
    r = await client.get(f"/regulations/{reg1['regulation']}/attainment-config")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_faculty_cannot_write_config(client, reg1, session_factory, seed):
    from app.enums import Role
    from app.models import User
    from app.security import hash_password
    async with session_factory() as s:
        s.add(User(email="fac@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"]))
        await s.commit()
    await login(client, "fac@alpha.edu")
    # faculty may READ
    assert (await client.get(f"/regulations/{reg1['regulation']}/attainment-config")).status_code == 200
    # but not WRITE
    r = await client.put(f"/regulations/{reg1['regulation']}/attainment-config", json={"target_pct": 50})
    assert r.status_code == 403
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_attainment_config.py -v`
Expected: FAIL — 404s (router not mounted) / import errors.

- [ ] **Step 3: Write the schemas**

Create `backend/app/schemas/attainment.py`:

```python
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.enums import AttainmentMethod


class AttainmentConfigIn(BaseModel):
    target_pct: float = Field(60.0, ge=0, le=100)
    method: AttainmentMethod = AttainmentMethod.BAND
    l1_min: float = Field(50.0, ge=0, le=100)
    l2_min: float = Field(60.0, ge=0, le=100)
    l3_min: float = Field(70.0, ge=0, le=100)
    internal_weight: float = Field(0.2, ge=0)
    external_weight: float = Field(0.8, ge=0)
    direct_weight: float = Field(1.0, ge=0)
    indirect_weight: float = Field(0.0, ge=0)

    @model_validator(mode="after")
    def _bands_ordered(self):
        if not (self.l1_min <= self.l2_min <= self.l3_min):
            raise ValueError("band thresholds must satisfy l1_min <= l2_min <= l3_min")
        return self


class AttainmentConfigOut(AttainmentConfigIn):
    model_config = ConfigDict(from_attributes=True)
    regulation_id: int


class COAttainmentOut(BaseModel):
    co_id: int
    code: str
    level: float | None
    internal_level: float | None
    external_level: float | None
    internal_pct: float | None
    external_pct: float | None
    students_internal: int
    students_external: int


class POAttainmentRow(BaseModel):
    id: int
    code: str
    level: float | None


class POAttainmentOut(BaseModel):
    pos: list[POAttainmentRow]
    psos: list[POAttainmentRow]
```

- [ ] **Step 4: Write the config router**

Create `backend/app/routers/attainment.py`:

```python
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
```

Then in `backend/app/main.py`: add `attainment` to the `from app.routers import (...)` tuple and add `app.include_router(attainment.router)` after `marks`.

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_attainment_config.py -v`
Expected: PASS (all 5).

- [ ] **Step 6: Commit**

```bash
git add backend/app/schemas/attainment.py backend/app/routers/attainment.py backend/app/main.py backend/tests/test_attainment_config.py
git commit -m "feat: attainment config API (get-with-defaults + put-upsert, IQAC-write)"
```

---

### Task 6: Attainment service (ORM → engine) + CO/PO read endpoints

**Files:**
- Create: `backend/app/services/__init__.py`, `backend/app/services/attainment.py`
- Modify: `backend/app/routers/attainment.py` (add CO + PO endpoints; move `_config_for_regulation` into the service and import it)
- Test: `backend/tests/test_attainment.py`

**Interfaces:**
- Consumes: engine surface (`co_attainment`, `po_rollup`, `COInput`, `QuestionInput`, `COContribution`, `AttainmentParams`, `DEFAULT_PARAMS`, `COResult`); models `Assessment, AttainmentConfig, CO, COPOMap, COPSOMap, Course, Mark, PO, PSO, Question, Regulation`; `AssessmentKind.END_SEM`; `scoped`.
- Produces:
  - `params_from_config(cfg:AttainmentConfig|None) -> AttainmentParams`
  - `config_for_regulation(session, tenant_id, regulation_id) -> AttainmentConfig|None`
  - `compute_course_co(session, tenant_id, course:Course) -> list[COResult]`
  - `compute_po(session, tenant_id, regulation_id:int) -> tuple[list[POAttainmentRow], list[POAttainmentRow]]`
  - routes `GET /courses/{course_id}/attainment` (→ `list[COAttainmentOut]`) and `GET /regulations/{regulation_id}/attainment/po` (→ `POAttainmentOut`), both `_staff`.

- [ ] **Step 1: Write the failing test**

Create `backend/tests/test_attainment.py`:

```python
import pytest

from app.enums import AssessmentKind, Bloom, CoursePart
from app.models import (
    Assessment, CO, COPOMap, Course, Mark, PO, Question, Student,
)
from tests.conftest import login


async def _seed_scenario(session_factory, reg_ids):
    """One course, one CO, an internal + an end-sem assessment, 3 students,
    a CO->PO weight. Returns ids."""
    tid = reg_ids["tenant"]
    async with session_factory() as s:
        course = Course(regulation_id=reg_ids["regulation"], code="CSX", title="X",
                        credits=4, part=CoursePart.PART_III, semester=1, tenant_id=tid)
        s.add(course)
        await s.flush()
        co = CO(course_id=course.id, code="CO1", statement="x", bloom=Bloom.K3, tenant_id=tid)
        po = PO(regulation_id=reg_ids["regulation"], code="PO1", statement="x", tenant_id=tid)
        s.add_all([co, po])
        await s.flush()
        s.add(COPOMap(co_id=co.id, po_id=po.id, weight=3, tenant_id=tid))
        internal = Assessment(course_id=course.id, kind=AssessmentKind.INTERNAL_TEST,
                              name="CT1", term="T", tenant_id=tid)
        endsem = Assessment(course_id=course.id, kind=AssessmentKind.END_SEM,
                            name="ESE", term="T", tenant_id=tid)
        s.add_all([internal, endsem])
        await s.flush()
        qi = Question(assessment_id=internal.id, co_id=co.id, number="1",
                      max_marks=10, bloom=Bloom.K3, tenant_id=tid)
        qe = Question(assessment_id=endsem.id, co_id=co.id, number="1",
                      max_marks=10, bloom=Bloom.K3, tenant_id=tid)
        s.add_all([qi, qe])
        await s.flush()
        studs = [Student(regulation_id=reg_ids["regulation"], roll_no=f"R{i}", name=f"S{i}",
                         tenant_id=tid) for i in range(1, 4)]
        s.add_all(studs)
        await s.flush()
        # internal: 8,6,3 -> %80,60,30 -> 2/3 clear=66.7 -> L2
        # end-sem:  9,7,5 -> %90,70,50 -> 2/3 clear=66.7 -> L2  ; blend = 2.0
        for stud, mi, me in zip(studs, [8, 6, 3], [9, 7, 5]):
            s.add(Mark(question_id=qi.id, student_id=stud.id, marks=mi, tenant_id=tid))
            s.add(Mark(question_id=qe.id, student_id=stud.id, marks=me, tenant_id=tid))
        await s.commit()
        return {"course": course.id, "co": co.id, "po": po.id}


@pytest.mark.asyncio
async def test_course_co_attainment_endpoint(client, reg1, session_factory):
    ids = await _seed_scenario(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    r = await client.get(f"/courses/{ids['course']}/attainment")
    assert r.status_code == 200, r.text
    rows = r.json()
    assert len(rows) == 1
    row = rows[0]
    assert row["co_id"] == ids["co"] and row["code"] == "CO1"
    assert row["internal_level"] == 2.0 and row["external_level"] == 2.0
    assert row["level"] == 2.0
    assert row["students_internal"] == 3 and row["students_external"] == 3


@pytest.mark.asyncio
async def test_po_rollup_endpoint(client, reg1, session_factory):
    ids = await _seed_scenario(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    r = await client.get(f"/regulations/{reg1['regulation']}/attainment/po")
    assert r.status_code == 200, r.text
    body = r.json()
    po_row = next(p for p in body["pos"] if p["id"] == ids["po"])
    assert po_row["code"] == "PO1"
    assert po_row["level"] == 2.0  # single CO level 2.0, weight 3 -> 2.0


@pytest.mark.asyncio
async def test_config_changes_attainment(client, reg1, session_factory):
    ids = await _seed_scenario(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    # raise the target so fewer students clear -> lower level
    await client.put(f"/regulations/{reg1['regulation']}/attainment-config",
                     json={"target_pct": 85})
    r = await client.get(f"/courses/{ids['course']}/attainment")
    row = r.json()[0]
    # internal: only 90/... none >=85 except the 80? 80<85 -> 0 clear -> L0 both groups
    assert row["level"] == 0.0


@pytest.mark.asyncio
async def test_attainment_cross_tenant_404(client, reg1, session_factory, seed):
    ids = await _seed_scenario(session_factory, reg1)
    await login(client, "iqac@beta.edu")  # tenant 2
    assert (await client.get(f"/courses/{ids['course']}/attainment")).status_code == 404
    assert (await client.get(
        f"/regulations/{reg1['regulation']}/attainment/po")).status_code == 404
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_attainment.py -v`
Expected: FAIL — 404 (endpoints absent).

- [ ] **Step 3: Write the service**

Create `backend/app/services/__init__.py` (empty).

Create `backend/app/services/attainment.py`:

```python
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.engine import (
    AttainmentParams, COContribution, COInput, COResult, DEFAULT_PARAMS,
    QuestionInput, co_attainment, po_rollup,
)
from app.enums import AssessmentKind
from app.models import (
    Assessment, AttainmentConfig, COPOMap, COPSOMap, Course, Mark, PO, PSO, Question,
)
from app.schemas.attainment import POAttainmentRow
from app.tenancy import scoped


def params_from_config(cfg: AttainmentConfig | None) -> AttainmentParams:
    if cfg is None:
        return DEFAULT_PARAMS
    return AttainmentParams(
        target_pct=cfg.target_pct, l1_min=cfg.l1_min, l2_min=cfg.l2_min, l3_min=cfg.l3_min,
        method=cfg.method.value, internal_weight=cfg.internal_weight,
        external_weight=cfg.external_weight,
    )


async def config_for_regulation(
    session: AsyncSession, tenant_id: int, regulation_id: int
) -> AttainmentConfig | None:
    return (await session.execute(
        scoped(select(AttainmentConfig), AttainmentConfig, tenant_id)
        .where(AttainmentConfig.regulation_id == regulation_id)
    )).scalar_one_or_none()


async def _co_inputs_for_course(
    session: AsyncSession, tenant_id: int, course_id: int
) -> list[COInput]:
    rows = (await session.execute(
        scoped(select(Question, Assessment.kind), Question, tenant_id)
        .join(Assessment, Assessment.id == Question.assessment_id)
        .where(Assessment.course_id == course_id)
    )).all()
    q_ids = [q.id for q, _ in rows]
    marks_by_q: dict[int, dict[int, float]] = defaultdict(dict)
    if q_ids:
        marks = (await session.execute(
            scoped(select(Mark), Mark, tenant_id).where(Mark.question_id.in_(q_ids))
        )).scalars().all()
        for m in marks:
            marks_by_q[m.question_id][m.student_id] = m.marks
    by_co: dict[int, list[QuestionInput]] = defaultdict(list)
    for q, kind in rows:
        by_co[q.co_id].append(QuestionInput(
            question_id=q.id, max_marks=q.max_marks,
            is_external=(kind == AssessmentKind.END_SEM),
            student_marks=dict(marks_by_q.get(q.id, {})),
        ))
    return [COInput(co_id=cid, questions=qs) for cid, qs in by_co.items()]


async def compute_course_co(
    session: AsyncSession, tenant_id: int, course: Course
) -> list[COResult]:
    cfg = await config_for_regulation(session, tenant_id, course.regulation_id)
    params = params_from_config(cfg)
    inputs = await _co_inputs_for_course(session, tenant_id, course.id)
    results = [co_attainment(ci, params) for ci in inputs]
    return sorted(results, key=lambda r: r.co_id)


async def compute_po(
    session: AsyncSession, tenant_id: int, regulation_id: int
) -> tuple[list[POAttainmentRow], list[POAttainmentRow]]:
    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id)
        .where(Course.regulation_id == regulation_id)
    )).scalars().all()
    co_level: dict[int, float] = {}
    for course in courses:
        for res in await compute_course_co(session, tenant_id, course):
            if res.level is not None:
                co_level[res.co_id] = res.level
    co_ids = list(co_level)
    po_contribs: dict[int, list[COContribution]] = defaultdict(list)
    pso_contribs: dict[int, list[COContribution]] = defaultdict(list)
    if co_ids:
        for m in (await session.execute(scoped(select(COPOMap), COPOMap, tenant_id)
                                        .where(COPOMap.co_id.in_(co_ids)))).scalars():
            po_contribs[m.po_id].append(
                COContribution(co_id=m.co_id, level=co_level[m.co_id], weight=m.weight))
        for m in (await session.execute(scoped(select(COPSOMap), COPSOMap, tenant_id)
                                        .where(COPSOMap.co_id.in_(co_ids)))).scalars():
            pso_contribs[m.pso_id].append(
                COContribution(co_id=m.co_id, level=co_level[m.co_id], weight=m.weight))
    pos = (await session.execute(scoped(select(PO), PO, tenant_id)
                                 .where(PO.regulation_id == regulation_id).order_by(PO.id))).scalars().all()
    psos = (await session.execute(scoped(select(PSO), PSO, tenant_id)
                                  .where(PSO.regulation_id == regulation_id).order_by(PSO.id))).scalars().all()
    po_rows = [POAttainmentRow(id=p.id, code=p.code, level=po_rollup(po_contribs.get(p.id, []))) for p in pos]
    pso_rows = [POAttainmentRow(id=p.id, code=p.code, level=po_rollup(pso_contribs.get(p.id, []))) for p in psos]
    return po_rows, pso_rows
```

- [ ] **Step 4: Add the read endpoints to the router**

In `backend/app/routers/attainment.py`: remove the local `_config_for_regulation` (import `config_for_regulation` from the service instead, and update `get_config`/`put_config` to call it), add the two model imports and the CO/PO endpoints.

Replace the import block and helper, and append the endpoints:

```python
from sqlalchemy import select

from app.models import CO, Course
from app.schemas.attainment import COAttainmentOut, POAttainmentOut
from app.services.attainment import compute_course_co, compute_po, config_for_regulation


@router.get("/courses/{course_id}/attainment", response_model=list[COAttainmentOut])
async def course_attainment(course_id: int,
                            tenant_id: int = Depends(get_tenant_id),
                            session: AsyncSession = Depends(get_session),
                            _: object = Depends(_staff)) -> list[COAttainmentOut]:
    course = await require_owned(session, Course, course_id, tenant_id)
    codes = dict((await session.execute(
        scoped(select(CO.id, CO.code), CO, tenant_id).where(CO.course_id == course_id)
    )).all())
    results = await compute_course_co(session, tenant_id, course)
    return [COAttainmentOut(code=codes.get(r.co_id, ""), **{
        k: getattr(r, k) for k in (
            "co_id", "level", "internal_level", "external_level",
            "internal_pct", "external_pct", "students_internal", "students_external")
    }) for r in results]


@router.get("/regulations/{regulation_id}/attainment/po", response_model=POAttainmentOut)
async def po_attainment(regulation_id: int,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> POAttainmentOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    pos, psos = await compute_po(session, tenant_id, regulation_id)
    return POAttainmentOut(pos=pos, psos=psos)
```

Update `get_config`/`put_config` to use the imported `config_for_regulation` and delete the router-local copy from Task 5. (If the router approaches the 400-line cap, it is already split cleanly — service holds the logic, router stays thin.)

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && .venv/Scripts/python -m pytest tests/test_attainment.py tests/test_attainment_config.py -v`
Expected: PASS (config tests still green + 4 new).

- [ ] **Step 6: Run the whole backend suite + type/lint**

Run: `cd backend && .venv/Scripts/python -m pytest -q && .venv/Scripts/python -m mypy app && .venv/Scripts/python -m ruff check app tests`
Expected: all green (≈ 79 prior + ~30 new tests).

- [ ] **Step 7: Commit**

```bash
git add backend/app/services backend/app/routers/attainment.py backend/tests/test_attainment.py
git commit -m "feat: attainment compute service + CO/PO read endpoints"
```

---

### Task 7: Frontend — attainment dashboard + PO/PSO rollup view

**Files:**
- Modify: `frontend/lib/api.ts`
- Create: `frontend/components/AttainmentTable.tsx`, `frontend/components/AttainmentTable.test.tsx`
- Create: `frontend/app/courses/[id]/attainment/page.tsx`, `frontend/app/regulations/[id]/attainment/page.tsx`

**Interfaces:**
- Consumes: backend `GET /courses/{id}/attainment`, `GET /regulations/{id}/attainment/po`, `GET/PUT /regulations/{id}/attainment-config`.
- Produces: `api.getCourseAttainment`, `api.getPoAttainment`, `api.getAttainmentConfig`, `api.saveAttainmentConfig`; `AttainmentTable` component (pure, prop-driven).

- [ ] **Step 1: Write the failing component test**

Create `frontend/components/AttainmentTable.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AttainmentTable } from "./AttainmentTable";

describe("AttainmentTable", () => {
  it("renders CO rows with level and a dash for null", () => {
    render(<AttainmentTable rows={[
      { co_id: 1, code: "CO1", level: 2.0, internal_level: 2, external_level: 2,
        internal_pct: 66.7, external_pct: 66.7, students_internal: 3, students_external: 3 },
      { co_id: 2, code: "CO2", level: null, internal_level: null, external_level: null,
        internal_pct: null, external_pct: null, students_internal: 0, students_external: 0 },
    ]} />);
    expect(screen.getByText("CO1")).toBeInTheDocument();
    expect(screen.getByText("2.00")).toBeInTheDocument();
    expect(screen.getByText("CO2")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run components/AttainmentTable.test.tsx`
Expected: FAIL — cannot resolve `./AttainmentTable`.

- [ ] **Step 3: Write the component**

Create `frontend/components/AttainmentTable.tsx`:

```tsx
export type COAttainment = {
  co_id: number;
  code: string;
  level: number | null;
  internal_level: number | null;
  external_level: number | null;
  internal_pct: number | null;
  external_pct: number | null;
  students_internal: number;
  students_external: number;
};

const fmt = (n: number | null) => (n === null ? "—" : n.toFixed(2));

export function AttainmentTable({ rows }: { rows: COAttainment[] }) {
  return (
    <table className="w-full text-sm border-collapse">
      <thead>
        <tr className="border-b text-left">
          <th className="py-2 pr-4">CO</th>
          <th className="py-2 pr-4">Internal</th>
          <th className="py-2 pr-4">End-sem</th>
          <th className="py-2 pr-4">Attainment</th>
          <th className="py-2 pr-4">Students (int/ext)</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.co_id} className="border-b">
            <td className="py-2 pr-4 font-medium">{r.code}</td>
            <td className="py-2 pr-4">{fmt(r.internal_level)}</td>
            <td className="py-2 pr-4">{fmt(r.external_level)}</td>
            <td className="py-2 pr-4 font-semibold">{fmt(r.level)}</td>
            <td className="py-2 pr-4 text-muted-foreground">
              {r.students_internal}/{r.students_external}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

- [ ] **Step 4: Add the API calls**

In `frontend/lib/api.ts`, add inside the `api` object (after the marks calls):

```ts
  getCourseAttainment: (courseId: number) => req(`/courses/${courseId}/attainment`),
  getPoAttainment: (regId: number) => req(`/regulations/${regId}/attainment/po`),
  getAttainmentConfig: (regId: number) => req(`/regulations/${regId}/attainment-config`),
  saveAttainmentConfig: (regId: number, cfg: Record<string, number | string>) =>
    req(`/regulations/${regId}/attainment-config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cfg),
    }),
```

- [ ] **Step 5: Write the pages**

Create `frontend/app/courses/[id]/attainment/page.tsx`:

```tsx
"use client";
import { use, useEffect, useState } from "react";
import { AttainmentTable, type COAttainment } from "@/components/AttainmentTable";
import { api } from "@/lib/api";

export default function CourseAttainmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const courseId = Number(id);
  const [rows, setRows] = useState<COAttainment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getCourseAttainment(courseId).then(setRows).catch((e) => setError(String(e)));
  }, [courseId]);

  if (error) return <main className="p-8 text-red-600">Failed to load: {error}</main>;
  if (!rows) return <main className="p-8">Loading…</main>;
  return (
    <main className="p-8 max-w-3xl">
      <h1 className="text-xl font-semibold mb-4">CO Attainment</h1>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">No questions/marks yet for this course.</p>
      ) : (
        <AttainmentTable rows={rows} />
      )}
    </main>
  );
}
```

Create `frontend/app/regulations/[id]/attainment/page.tsx`:

```tsx
"use client";
import { use, useEffect, useState } from "react";
import { api } from "@/lib/api";

type Row = { id: number; code: string; level: number | null };

export default function PoAttainmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const regId = Number(id);
  const [data, setData] = useState<{ pos: Row[]; psos: Row[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getPoAttainment(regId).then(setData).catch((e) => setError(String(e)));
  }, [regId]);

  if (error) return <main className="p-8 text-red-600">Failed to load: {error}</main>;
  if (!data) return <main className="p-8">Loading…</main>;
  const section = (title: string, rows: Row[]) => (
    <section className="mb-8">
      <h2 className="text-lg font-medium mb-2">{title}</h2>
      <table className="w-full text-sm border-collapse">
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b">
              <td className="py-2 pr-4 font-medium">{r.code}</td>
              <td className="py-2 pr-4">{r.level === null ? "—" : r.level.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
  return (
    <main className="p-8 max-w-2xl">
      <h1 className="text-xl font-semibold mb-4">PO / PSO Attainment</h1>
      {section("Program Outcomes", data.pos)}
      {section("Program-Specific Outcomes", data.psos)}
    </main>
  );
}
```

- [ ] **Step 6: Run tests + typecheck + lint**

Run: `cd frontend && npx vitest run && npx tsc --noEmit && npx eslint .`
Expected: all green (prior 3 tests + 1 new; tsc/eslint clean).

- [ ] **Step 7: Commit**

```bash
git add frontend/lib/api.ts frontend/components/AttainmentTable.tsx frontend/components/AttainmentTable.test.tsx "frontend/app/courses/[id]/attainment/page.tsx" "frontend/app/regulations/[id]/attainment/page.tsx"
git commit -m "feat: attainment dashboard (CO table) + PO/PSO rollup page"
```

---

### Task 8: Seed data for a non-trivial attainment + docs + finish-line verification

**Files:**
- Modify: `backend/scripts/seed_demo.py`
- Modify: `PROJECT.md`, `docs/superpowers/plans/2026-07-05-attainment-engine.md` (check the boxes)

**Interfaces:**
- Consumes: existing seed objects (`co1`, `co2`, `course`, `reg`, `student`).
- Produces: an END_SEM assessment + more marks + a second student so the demo `/courses/{id}/attainment` shows real levels, and a printed attainment URL.

- [ ] **Step 1: Extend the demo seed**

In `backend/scripts/seed_demo.py`, after the existing internal `assessment`/`q1`/`q2`/`Mark` block and before `await s.commit()`, add a second student, an end-sem assessment with two questions (tagged CO1/CO2), and marks for both students on the internal and end-sem questions, plus an `AttainmentConfig` row. Import `AttainmentConfig` at the top (`from app.models import ... AttainmentConfig`). Insert:

```python
        student2 = Student(regulation_id=reg.id, roll_no="22CS002", name="Bala", tenant_id=cid)
        s.add(student2)
        await s.flush()
        s.add(Enrollment(student_id=student2.id, course_id=course.id,
                         term="2024-ODD", tenant_id=cid))
        ese = Assessment(course_id=course.id, kind=AssessmentKind.END_SEM,
                         name="ESE", term="2024-ODD", tenant_id=cid)
        s.add(ese)
        await s.flush()
        eq1 = Question(assessment_id=ese.id, co_id=co1.id, number="1",
                       max_marks=10, bloom=Bloom.K3, tenant_id=cid)
        eq2 = Question(assessment_id=ese.id, co_id=co2.id, number="2",
                       max_marks=10, bloom=Bloom.K4, tenant_id=cid)
        s.add_all([eq1, eq2])
        await s.flush()
        # internal q1(max5): Asha already 4; add Bala 3. end-sem: both students both COs.
        s.add_all([
            Mark(question_id=q1.id, student_id=student2.id, marks=3, tenant_id=cid),
            Mark(question_id=q2.id, student_id=student.id, marks=7, tenant_id=cid),
            Mark(question_id=q2.id, student_id=student2.id, marks=5, tenant_id=cid),
            Mark(question_id=eq1.id, student_id=student.id, marks=8, tenant_id=cid),
            Mark(question_id=eq1.id, student_id=student2.id, marks=6, tenant_id=cid),
            Mark(question_id=eq2.id, student_id=student.id, marks=9, tenant_id=cid),
            Mark(question_id=eq2.id, student_id=student2.id, marks=4, tenant_id=cid),
        ])
        s.add(AttainmentConfig(regulation_id=reg.id, tenant_id=cid))
```

And add to the printed URLs block:

```python
        print(f"  Attainment: http://localhost:3000/courses/{course.id}/attainment")
        print(f"  PO rollup : http://localhost:3000/regulations/{reg.id}/attainment")
```

- [ ] **Step 2: Verify the seed against a fresh DB**

Run (Postgres up):
```
cd backend && .venv/Scripts/python -m alembic downgrade base && .venv/Scripts/python -m alembic upgrade head && .venv/Scripts/python -m scripts.seed_demo
```
Expected: prints "Seeded demo tenant." with the new Attainment + PO-rollup URLs, no errors.

- [ ] **Step 3: Live golden-path check**

Start the API on a **free** port (avoid the Plan-3 Errno 10048 trap — check `netstat -ano | findstr :8000` first, kill stale PIDs or use `--port 8010`):
```
cd backend && .venv/Scripts/python -m uvicorn app.main:app --port 8010
```
In another shell, log in as `iqac@demo.edu`/`pw` (persist the cookie) and GET `/courses/<demo course id>/attainment` and `/regulations/<reg id>/attainment/po`. Confirm CO rows carry non-null `level`s and the PO rollup returns numbers. Stop the server.

- [ ] **Step 4: Full finish-line checklist**

Run:
```
cd backend && .venv/Scripts/python -m pytest -q && .venv/Scripts/python -m mypy app && .venv/Scripts/python -m ruff check app tests
cd ../frontend && npx vitest run && npx tsc --noEmit && npx eslint .
```
Expected: all green. Confirm no secrets/tokens in the diff (`git diff --staged`).

- [ ] **Step 5: Update PROJECT.md + memory**

In `PROJECT.md`: add a dated "Current State" bullet for Plan 4 (engine + config + CO/PO endpoints + dashboard), flip the roadmap line to `(4) Attainment Engine ✅ → (5) CQI Agent ← next`, and note the cohort-rule + 100%-direct MVP decisions. Update the OBE project memory's "Progress"/"Next" to point at Plan 5 (CQI Agent).

- [ ] **Step 6: Commit**

```bash
git add backend/scripts/seed_demo.py PROJECT.md docs/superpowers/plans/2026-07-05-attainment-engine.md
git commit -m "docs: mark Plan 4 (Attainment Engine) complete + extend demo seed"
```

---

## Self-Review

**Spec coverage (§5):**
- §5.1 band method (pool CO questions, per-student total, 60% target, %-clearing → band, internal/external 80/20 blend) → Tasks 2 + 6. ✅
- §5.1 alternate `average-%` method → Task 3. ✅
- §5.2 PO/PSO rollup `Σ(level×weight)/Σweight` → Tasks 4 + 6. ✅
- `AttainmentConfig` (target%, bands, method, direct/indirect, external/internal) per regulation → Tasks 1 + 5. ✅
- "pure functions, zero I/O" → Task 2 module docstring + Global Constraints; engine imports only `dataclasses`. ✅
- §9 testing (golden + empty/all-below/single-student/single-question edges; cross-tenant) → Tasks 2, 4, 5, 6. ✅
- Direct/indirect 100% direct MVP; config carries the knob unused → Task 1 columns + Global Constraints. ✅

**Placeholder scan:** No TBD/TODO; every code step shows full code; commands have expected output. ✅

**Type consistency:** `COResult` fields, `AttainmentParams` fields, `COContribution`, `co_attainment`/`po_rollup` signatures are identical across Tasks 2/3/4/6. `AttainmentConfigIn/Out`, `COAttainmentOut`, `POAttainmentRow`, `POAttainmentOut` identical across Tasks 5/6/7. `params_from_config`/`config_for_regulation`/`compute_course_co`/`compute_po` names match between service (Task 6) and router usage. Frontend `COAttainment` type matches `COAttainmentOut`. ✅

**Deliberate deferrals (not spec gaps):** persisting `COAttainment`/`POAttainment` snapshot tables (spec §4 lists them as stored) is deferred to Plan 5, where the CQI loop's cross-cycle comparison first needs history; Plan 4 computes on-demand and returns the exact shape a snapshot would store. Documented in the Plan-4 PROJECT.md note.

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-05-attainment-engine.md`. Two execution options:

1. **Subagent-Driven (recommended)** — a fresh subagent per task with two-stage review between tasks (matches how Plans 1–3 were built).
2. **Inline Execution** — execute tasks in this session with checkpoints.

Which approach?
