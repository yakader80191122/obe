# Assessment & Marks Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the assessment layer — Students, Enrollments, Assessments, CO/Bloom-tagged Questions, and per-question Marks — plus a round-trip Excel import (generate template → fill → parse → validate → store) and a spreadsheet-style marks-grid editor, all strictly tenant-scoped and regulation-consistent.

**Architecture:** Everything hangs off the Plan 1/2 spine. A **Student** belongs to a `Regulation` (the cohort anchor — a student is assessed under the regulation they were admitted into). An **Enrollment** links a student to a `Course` for a term. An **Assessment** belongs to a course; its **Questions** each tag one `CO` (which must live in that course) and a Bloom level and carry a max mark; a **Mark** is one student's score on one question. The Excel `imports` module is pure data-in/data-out (openpyxl, no DB session) so it is unit-testable in isolation; routers wrap it with tenant/enrollment validation. This plan builds the **data model, API, import pipeline, and grid** — it does **not** compute attainment (that is Plan 4, which consumes these `Mark` rows).

**Tech Stack:** Python 3.12, FastAPI, SQLAlchemy 2 (async, asyncpg), Alembic, Pydantic v2, **openpyxl** (new), pytest + pytest-asyncio + httpx (SQLite in-memory for tests); Next.js 16 (App Router) + TypeScript + Tailwind + Vitest/Testing Library. Same toolchain as Plans 1–2 — extend, don't re-scaffold.

## Global Constraints

- Python **3.12+**, Node **20+**, Postgres **16+** (`postgres:16-alpine`), Docker Compose v2 — DAK dependency floor (carried from Plan 1).
- Multi-tenancy: shared DB, shared schema, **`tenant_id` (college id) on every tenant-owned table** via `TenantMixin`; every tenant-scoped query filters by `tenant_id`. Super Admin is the only cross-tenant role and has **no** tenant scope (`get_tenant_id` raises 403 for it). Only IQAC / HOD / FACULTY roles reach these routes — see role note.
- **Regulation-consistency invariant** (enforce in the route, not by trusting ids):
  - Enrollment: the `Student` and the `Course` must share the **same regulation** (and tenant).
  - Question: the tagged `CO` must belong to the `Assessment`'s `Course`.
  - Mark: the `Question` must belong to the target `Assessment`; the `Student` must be **enrolled** in that assessment's course.
- **Marks:** stored as float, `>= 0`, and **≤ the question's `max_marks`** (validated in the route). Max marks: float `> 0`.
- Per-parent uniqueness: `Student.roll_no` unique per regulation; `Enrollment(student_id, course_id, term)` unique; `Assessment(course_id, name, term)` unique; `Question(assessment_id, number)` unique; `Mark(question_id, student_id)` unique.
- Observability baseline already wired (Plan 1): structured JSON logs, `/healthz` + `/readyz`. No new infra.
- No billing / no currency. No Anthropic/Claude (not used in this plan).
- File-size soft caps (DAK): function 50 lines, route/service module 400, model/schema module ~200, aggregator (`main.py`) 200. Split by responsibility when approached.
- TDD: every behavior gets a failing test first. One commit per task minimum. Follow the **exact** patterns already in `backend/app/routers/courses.py` and `backend/app/routers/mappings.py` (thin router, `require_roles`, `get_tenant_id`, `scoped`, `require_owned` parent re-fetch on nested create, `_upsert` helper).

**Role note:** Per spec §2/§8, **Faculty define assessments, questions, and enter marks** — so assessment/question/marks routes include `Role.FACULTY`. The **student roster and enrollments** are admin setup → `Role.IQAC` + `Role.HOD` only (no Faculty). Called out per-task.

---

## File Structure

```
backend/
  pyproject.toml                   # MODIFY: add openpyxl dependency
  app/
    enums.py                       # MODIFY: add AssessmentKind
    models/
      __init__.py                  # MODIFY: register new models
      assessment.py                # CREATE: Student, Enrollment, Assessment, Question, Mark
    schemas/
      assessment.py                # CREATE: student/enrollment/assessment/question schemas
      marks.py                     # CREATE: mark grid + import schemas
    imports/
      __init__.py                  # CREATE
      excel.py                     # CREATE: pure build_template() / parse_marks() (openpyxl, no DB)
    routers/
      students.py                  # CREATE: Student CRUD (IQAC/HOD)
      enrollments.py               # CREATE: Enrollment CRUD (IQAC/HOD)
      assessments.py               # CREATE: Assessment + Question CRUD (Faculty-writable)
      marks.py                     # CREATE: marks upsert/grid + template/import endpoints
    main.py                        # MODIFY: include the four new routers
    alembic/versions/              # one new autogenerated migration
  tests/
    conftest.py                    # MODIFY: add course1 fixture (course + CO under reg1)
    test_models_assessment.py      # CREATE
    test_students.py               # CREATE
    test_enrollments.py            # CREATE
    test_assessments.py            # CREATE
    test_marks.py                  # CREATE
    test_excel_import.py           # CREATE (round-trip, no HTTP)
    test_marks_import_api.py       # CREATE (template + import endpoints)
frontend/
  lib/api.ts                       # MODIFY: assessment/marks/import calls
  components/MarksGrid.tsx         # CREATE: pure grid component
  components/MarksGrid.test.tsx    # CREATE: Vitest render test
  app/assessments/[id]/marks/page.tsx  # CREATE: grid editor + template/import
```

---

### Task 1: Assessment enums + models + migration

**Files:**
- Modify: `backend/app/enums.py`, `backend/app/models/__init__.py`, `backend/pyproject.toml`
- Create: `backend/app/models/assessment.py`
- Test: `backend/tests/test_models_assessment.py`
- Migration: `backend/alembic/versions/` (autogenerated)

**Interfaces:**
- Consumes: `Base, TenantMixin, TimestampMixin`; `regulations.id`, `courses.id`, `cos.id`; `app.enums:Bloom`.
- Produces (all extend `TenantMixin, TimestampMixin` → each has `id`, `tenant_id`, `created_at`, `updated_at`):
  - `app.enums:AssessmentKind(INTERNAL_TEST, ASSIGNMENT, END_SEM)`
  - `Student(regulation_id → regulations.id, roll_no: str, name: str)` — `UniqueConstraint(regulation_id, roll_no)`
  - `Enrollment(student_id → students.id, course_id → courses.id, term: str)` — `UniqueConstraint(student_id, course_id, term)`
  - `Assessment(course_id → courses.id, kind: AssessmentKind, name: str, term: str)` — `UniqueConstraint(course_id, name, term)`
  - `Question(assessment_id → assessments.id, co_id → cos.id, number: str, max_marks: float, bloom: Bloom)` — `UniqueConstraint(assessment_id, number)`, `CheckConstraint(max_marks > 0)`
  - `Mark(question_id → questions.id, student_id → students.id, marks: float)` — `UniqueConstraint(question_id, student_id)`, `CheckConstraint(marks >= 0)`

- [ ] **Step 1: Add `openpyxl` to `backend/pyproject.toml`**

In the `dependencies = [ ... ]` array add the line (keep the others):
```toml
    "openpyxl>=3.1",
```
Then run: `cd backend && uv add openpyxl` (updates `uv.lock`). If `uv add` is unavailable, run `uv sync` after editing.

- [ ] **Step 2: Add `AssessmentKind` to `backend/app/enums.py`**

Append (keep existing `Role`, `Bloom`, `CoursePart`):
```python
class AssessmentKind(str, enum.Enum):
    INTERNAL_TEST = "internal_test"
    ASSIGNMENT = "assignment"
    END_SEM = "end_sem"
```

- [ ] **Step 3: Create `backend/app/models/assessment.py`**

```python
from sqlalchemy import (
    CheckConstraint, Enum as SAEnum, Float, ForeignKey, String, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.enums import AssessmentKind, Bloom
from app.models.base import Base, TenantMixin, TimestampMixin


class Student(Base, TenantMixin, TimestampMixin):
    __tablename__ = "students"
    __table_args__ = (UniqueConstraint("regulation_id", "roll_no", name="uq_student_reg_roll"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    regulation_id: Mapped[int] = mapped_column(ForeignKey("regulations.id"), index=True)
    roll_no: Mapped[str] = mapped_column(String(30))
    name: Mapped[str] = mapped_column(String(255))


class Enrollment(Base, TenantMixin, TimestampMixin):
    __tablename__ = "enrollments"
    __table_args__ = (
        UniqueConstraint("student_id", "course_id", "term", name="uq_enrollment"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    term: Mapped[str] = mapped_column(String(20))


class Assessment(Base, TenantMixin, TimestampMixin):
    __tablename__ = "assessments"
    __table_args__ = (
        UniqueConstraint("course_id", "name", "term", name="uq_assessment_course_name_term"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    kind: Mapped[AssessmentKind] = mapped_column(SAEnum(AssessmentKind, name="assessment_kind"))
    name: Mapped[str] = mapped_column(String(120))
    term: Mapped[str] = mapped_column(String(20))


class Question(Base, TenantMixin, TimestampMixin):
    __tablename__ = "questions"
    __table_args__ = (
        UniqueConstraint("assessment_id", "number", name="uq_question_assessment_number"),
        CheckConstraint("max_marks > 0", name="ck_question_max_marks"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    assessment_id: Mapped[int] = mapped_column(ForeignKey("assessments.id"), index=True)
    co_id: Mapped[int] = mapped_column(ForeignKey("cos.id"), index=True)
    number: Mapped[str] = mapped_column(String(20))
    max_marks: Mapped[float] = mapped_column(Float)
    bloom: Mapped[Bloom] = mapped_column(SAEnum(Bloom, name="bloom"))


class Mark(Base, TenantMixin, TimestampMixin):
    __tablename__ = "marks"
    __table_args__ = (
        UniqueConstraint("question_id", "student_id", name="uq_mark_question_student"),
        CheckConstraint("marks >= 0", name="ck_mark_nonneg"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("students.id"), index=True)
    marks: Mapped[float] = mapped_column(Float)
```
Note: `Question.bloom` reuses the existing `bloom` PG enum type created in Plan 2 (`SAEnum(Bloom, name="bloom")`). Because that enum type already exists in the DB, **the autogenerated migration in Step 7 may emit `sa.Enum(..., name="bloom")` with `create_type=True`, which will fail on upgrade** ("type bloom already exists"). Fix it in Step 7 by setting `create_type=False` on the reused enum (see that step). The `assessment_kind` enum is new and creates normally.

- [ ] **Step 4: Register the models in `backend/app/models/__init__.py`**

Replace the file with:
```python
from app.models.assessment import Assessment, Enrollment, Mark, Question, Student
from app.models.base import Base
from app.models.courses import CO, COPOMap, COPSOMap, Course
from app.models.org import College, Department, Program, Regulation
from app.models.outcomes import PEO, PO, PSO, POPEOMap
from app.models.user import User

__all__ = [
    "Base",
    "College", "Department", "Program", "Regulation",
    "PEO", "PO", "PSO", "POPEOMap",
    "Course", "CO", "COPOMap", "COPSOMap",
    "Student", "Enrollment", "Assessment", "Question", "Mark",
    "User",
]
```

- [ ] **Step 5: Write the failing model test**

Create `backend/tests/test_models_assessment.py`:
```python
from app.enums import AssessmentKind
from app.models import Assessment, Enrollment, Mark, Question, Student


def test_assessment_kind_values():
    assert [k.value for k in AssessmentKind] == ["internal_test", "assignment", "end_sem"]


def test_assessment_models_are_tenant_scoped():
    for model in (Student, Enrollment, Assessment, Question, Mark):
        assert "tenant_id" in model.__table__.columns


def test_question_tags_co_and_bloom():
    cols = Question.__table__.columns
    assert "co_id" in cols and "bloom" in cols and "max_marks" in cols


def test_mark_links_question_and_student_uniquely():
    uniques = {
        tuple(sorted(c.name for c in con.columns))
        for con in Mark.__table__.constraints
        if con.__class__.__name__ == "UniqueConstraint"
    }
    assert ("question_id", "student_id") in uniques


def test_mark_has_nonneg_check():
    checks = [c for c in Mark.__table__.constraints
              if c.__class__.__name__ == "CheckConstraint"]
    assert any("marks" in str(c.sqltext) for c in checks)
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_models_assessment.py -v`
Expected: PASS (models importable + invariants hold). If it errors on import, fix Steps 2–4 and re-run.

- [ ] **Step 7: Generate, fix, and apply the migration**

Run:
```bash
cd backend
docker compose up -d db
uv run alembic revision --autogenerate -m "assessment: students enrollments assessments questions marks"
```
**Open the generated file** and confirm it creates exactly `students`, `enrollments`, `assessments`, `questions`, `marks` (with their unique + check constraints and FKs) and the new `assessment_kind` enum, and **drops nothing unrelated**. Then fix the reused `bloom` enum so upgrade does not try to re-create it: in the `questions` table creation, change the bloom column from
```python
sa.Column('bloom', sa.Enum('k1','k2','k3','k4','k5','k6', name='bloom'), nullable=False),
```
to pass an existing type:
```python
sa.Column('bloom', sa.Enum('k1','k2','k3','k4','k5','k6', name='bloom', create_type=False), nullable=False),
```
and if autogenerate added a standalone `bloom` `sa.Enum(...).create(op.get_bind())` call, delete it. Leave `assessment_kind` as-is (it is genuinely new). Then:
```bash
uv run alembic upgrade head
```
Expected: upgrade succeeds; `\dt` shows the five new tables. If it errors `type "bloom" already exists`, the `create_type=False` fix was missed — re-open and apply it.

- [ ] **Step 8: Commit**

```bash
git add backend/pyproject.toml backend/uv.lock backend/app/enums.py backend/app/models/assessment.py backend/app/models/__init__.py backend/tests/test_models_assessment.py backend/alembic/versions
git commit -m "feat: assessment models (student/enrollment/assessment/question/mark) + migration"
```

---

### Task 2: `course1` fixture + Student CRUD router

**Files:**
- Modify: `backend/tests/conftest.py` (add `course1` fixture)
- Create: `backend/app/schemas/assessment.py` (student schemas), `backend/app/routers/students.py`
- Modify: `backend/app/main.py` (include students router)
- Test: `backend/tests/test_students.py`

**Interfaces:**
- Consumes: `require_owned, scoped, get_tenant_id, require_roles`; `Student, Regulation`.
- Produces:
  - test fixture `course1(session_factory, reg1) -> {"course": int, "co": int, "po": int}` — a `Course` + one `CO` + one `PO` under `reg1`'s regulation (tenant = college 1). Used by Tasks 3–7.
  - schemas `StudentIn{roll_no, name}` / `StudentOut{id, regulation_id, roll_no, name}`.
  - endpoints (roles **IQAC + HOD**): `POST /regulations/{regulation_id}/students`, `GET /regulations/{regulation_id}/students`. Create re-fetches the regulation via `require_owned` (404 cross-tenant).

- [ ] **Step 1: Add the `course1` fixture to `backend/tests/conftest.py`**

Extend the existing model import in conftest to include `CO, Course, PO` (e.g. `from app.models import CO, Course, Department, PO, Program, Regulation`). Then append:
```python
@pytest_asyncio.fixture
async def course1(session_factory, reg1):
    """A Course + one CO + one PO under reg1 (college 1). Returns ids."""
    from app.enums import Bloom, CoursePart
    async with session_factory() as s:
        course = Course(regulation_id=reg1["regulation"], code="CS101", title="Prog I",
                        credits=4, part=CoursePart.PART_III, semester=1,
                        tenant_id=reg1["tenant"])
        s.add(course)
        await s.flush()
        co = CO(course_id=course.id, code="CO1", statement="x", bloom=Bloom.K3,
                tenant_id=reg1["tenant"])
        po = PO(regulation_id=reg1["regulation"], code="PO1", statement="x",
                tenant_id=reg1["tenant"])
        s.add_all([co, po])
        await s.commit()
        return {"course": course.id, "co": co.id, "po": po.id}
```

- [ ] **Step 2: Create `backend/app/schemas/assessment.py` (student schemas)**

```python
from pydantic import BaseModel, ConfigDict


class StudentIn(BaseModel):
    roll_no: str
    name: str


class StudentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    roll_no: str
    name: str
```

- [ ] **Step 3: Write the failing students test**

Create `backend/tests/test_students.py`:
```python
async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def test_create_and_list_student(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    r = await client.post(f"/regulations/{reg}/students",
                          json={"roll_no": "22CS001", "name": "Asha"})
    assert r.status_code == 201, r.text
    assert r.json()["roll_no"] == "22CS001"
    listing = await client.get(f"/regulations/{reg}/students")
    assert [s["roll_no"] for s in listing.json()] == ["22CS001"]


async def test_other_tenant_cannot_add_student(client, seed, reg1):
    await _login(client, seed["iqac2"])
    r = await client.post(f"/regulations/{reg1['regulation']}/students",
                          json={"roll_no": "X", "name": "Y"})
    assert r.status_code == 404
```

- [ ] **Step 4: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_students.py -v`
Expected: FAIL — 404 on `/regulations/{id}/students` (router absent).

- [ ] **Step 5: Implement `backend/app/routers/students.py`**

```python
from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Regulation, Student
from app.schemas.assessment import StudentIn, StudentOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["students"])
_staff = require_roles(Role.IQAC, Role.HOD)


@router.post("/regulations/{regulation_id}/students", response_model=StudentOut,
             status_code=status.HTTP_201_CREATED)
async def create_student(regulation_id: int, body: StudentIn,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         _: object = Depends(_staff)) -> Student:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    student = Student(regulation_id=regulation_id, roll_no=body.roll_no,
                      name=body.name, tenant_id=tenant_id)
    session.add(student)
    await session.commit()
    await session.refresh(student)
    return student


@router.get("/regulations/{regulation_id}/students", response_model=list[StudentOut])
async def list_students(regulation_id: int,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> list[Student]:
    stmt = (scoped(select(Student), Student, tenant_id)
            .where(Student.regulation_id == regulation_id).order_by(Student.roll_no))
    return list((await session.execute(stmt)).scalars().all())
```

- [ ] **Step 6: Wire the router in `backend/app/main.py`**

Extend the routers import to include `students` and add `app.include_router(students.router)` alongside the others.

- [ ] **Step 7: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_students.py -v`
Expected: PASS (2 tests).

- [ ] **Step 8: Commit**

```bash
git add backend/tests/conftest.py backend/app/schemas/assessment.py backend/app/routers/students.py backend/app/main.py backend/tests/test_students.py
git commit -m "feat: student roster CRUD (regulation-scoped, IQAC/HOD) + course1 fixture"
```

---

### Task 3: Enrollment router (student↔course↔term)

**Files:**
- Modify: `backend/app/schemas/assessment.py` (enrollment schemas)
- Create: `backend/app/routers/enrollments.py`
- Modify: `backend/app/main.py` (include enrollments router)
- Test: `backend/tests/test_enrollments.py`

**Interfaces:**
- Consumes: `Student, Course, Enrollment`; `require_owned, scoped, get_tenant_id, require_roles`.
- Produces:
  - schemas `EnrollmentIn{student_id, term}` / `EnrollmentOut{id, student_id, course_id, term}`.
  - endpoints (IQAC + HOD), under `/courses/{course_id}`: `POST /enrollments`, `GET /enrollments`. Create validates the student and course share a regulation (else 404); duplicate `(student_id, course_id, term)` → 409.

- [ ] **Step 1: Add enrollment schemas to `backend/app/schemas/assessment.py`**

Append:
```python
class EnrollmentIn(BaseModel):
    student_id: int
    term: str


class EnrollmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    student_id: int
    course_id: int
    term: str
```

- [ ] **Step 2: Write the failing enrollments test**

Create `backend/tests/test_enrollments.py`:
```python
async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _student(client, reg, roll="22CS001"):
    return (await client.post(f"/regulations/{reg}/students",
            json={"roll_no": roll, "name": "Asha"})).json()["id"]


async def test_enroll_and_list(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid = await _student(client, reg1["regulation"])
    r = await client.post(f"/courses/{course1['course']}/enrollments",
                          json={"student_id": sid, "term": "2024-ODD"})
    assert r.status_code == 201, r.text
    listing = await client.get(f"/courses/{course1['course']}/enrollments")
    assert listing.json()[0]["student_id"] == sid


async def test_duplicate_enrollment_conflicts(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid = await _student(client, reg1["regulation"])
    body = {"student_id": sid, "term": "2024-ODD"}
    assert (await client.post(f"/courses/{course1['course']}/enrollments", json=body)).status_code == 201
    assert (await client.post(f"/courses/{course1['course']}/enrollments", json=body)).status_code == 409


async def test_cannot_enroll_student_from_other_regulation(client, seed, reg1, course1):
    # A student id that does not exist under this tenant/regulation → 404.
    await _login(client, seed["iqac1"])
    r = await client.post(f"/courses/{course1['course']}/enrollments",
                          json={"student_id": 99999, "term": "2024-ODD"})
    assert r.status_code == 404
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_enrollments.py -v`
Expected: FAIL — 404/405 on `/courses/{id}/enrollments`.

- [ ] **Step 4: Implement `backend/app/routers/enrollments.py`**

```python
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Course, Enrollment, Student
from app.schemas.assessment import EnrollmentIn, EnrollmentOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["enrollments"])
_staff = require_roles(Role.IQAC, Role.HOD)


@router.post("/courses/{course_id}/enrollments", response_model=EnrollmentOut,
             status_code=status.HTTP_201_CREATED)
async def enroll(course_id: int, body: EnrollmentIn,
                 tenant_id: int = Depends(get_tenant_id),
                 session: AsyncSession = Depends(get_session),
                 _: object = Depends(_staff)) -> Enrollment:
    course = await require_owned(session, Course, course_id, tenant_id)
    student = await require_owned(session, Student, body.student_id, tenant_id)
    if student.regulation_id != course.regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student not in course's regulation")
    exists = (await session.execute(
        scoped(select(Enrollment), Enrollment, tenant_id)
        .where(Enrollment.student_id == body.student_id,
               Enrollment.course_id == course_id,
               Enrollment.term == body.term)
    )).scalar_one_or_none()
    if exists is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Already enrolled")
    row = Enrollment(student_id=body.student_id, course_id=course_id,
                     term=body.term, tenant_id=tenant_id)
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row


@router.get("/courses/{course_id}/enrollments", response_model=list[EnrollmentOut])
async def list_enrollments(course_id: int,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           _: object = Depends(_staff)) -> list[Enrollment]:
    await require_owned(session, Course, course_id, tenant_id)
    stmt = (scoped(select(Enrollment), Enrollment, tenant_id)
            .where(Enrollment.course_id == course_id).order_by(Enrollment.id))
    return list((await session.execute(stmt)).scalars().all())
```

- [ ] **Step 5: Wire the router in `backend/app/main.py`**

Extend the routers import to include `enrollments` and add `app.include_router(enrollments.router)`.

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_enrollments.py -v`
Expected: PASS (3 tests).

- [ ] **Step 7: Commit**

```bash
git add backend/app/schemas/assessment.py backend/app/routers/enrollments.py backend/app/main.py backend/tests/test_enrollments.py
git commit -m "feat: enrollment CRUD with regulation-consistency + duplicate guard"
```

---

### Task 4: Assessment + Question CRUD router (Faculty-writable)

**Files:**
- Modify: `backend/app/schemas/assessment.py` (assessment + question schemas)
- Create: `backend/app/routers/assessments.py`
- Modify: `backend/app/main.py` (include assessments router)
- Test: `backend/tests/test_assessments.py`

**Interfaces:**
- Consumes: `Course, CO, Assessment, Question`; `require_owned, scoped, get_tenant_id, require_roles`; `AssessmentKind, Bloom`.
- Produces:
  - schemas `AssessmentIn{kind: AssessmentKind, name, term}` / `AssessmentOut{id, course_id, kind, name, term}`; `QuestionIn{co_id, number, max_marks: float, bloom: Bloom}` / `QuestionOut{id, assessment_id, co_id, number, max_marks, bloom}`.
  - endpoints (roles **IQAC + HOD + FACULTY**):
    `POST /courses/{course_id}/assessments`, `GET /courses/{course_id}/assessments`,
    `POST /assessments/{assessment_id}/questions`, `GET /assessments/{assessment_id}/questions`.
    Question create validates the CO belongs to the assessment's course (else 404).

- [ ] **Step 1: Add assessment + question schemas to `backend/app/schemas/assessment.py`**

Add `from app.enums import AssessmentKind, Bloom` to the top of the file, then append:
```python
class AssessmentIn(BaseModel):
    kind: AssessmentKind
    name: str
    term: str


class AssessmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    course_id: int
    kind: AssessmentKind
    name: str
    term: str


class QuestionIn(BaseModel):
    co_id: int
    number: str
    max_marks: float
    bloom: Bloom


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    assessment_id: int
    co_id: int
    number: str
    max_marks: float
    bloom: Bloom
```

- [ ] **Step 2: Write the failing assessments test**

Create `backend/tests/test_assessments.py`:
```python
async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _assessment(client, course_id):
    return (await client.post(f"/courses/{course_id}/assessments",
            json={"kind": "internal_test", "name": "CT1", "term": "2024-ODD"})).json()["id"]


async def test_create_assessment_and_question(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    aid = await _assessment(client, course1["course"])
    q = await client.post(f"/assessments/{aid}/questions", json={
        "co_id": course1["co"], "number": "1a", "max_marks": 5, "bloom": "k3"})
    assert q.status_code == 201, q.text
    assert q.json()["max_marks"] == 5
    listing = await client.get(f"/assessments/{aid}/questions")
    assert [x["number"] for x in listing.json()] == ["1a"]


async def test_bad_kind_rejected(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    r = await client.post(f"/courses/{course1['course']}/assessments",
                          json={"kind": "quiz", "name": "x", "term": "t"})
    assert r.status_code == 422


async def test_question_co_from_other_course_rejected(client, seed, reg1, course1, session_factory):
    # Create a CO under a *different* course; tagging it must 404.
    from app.enums import Bloom, CoursePart
    from app.models import CO, Course
    async with session_factory() as s:
        other = Course(regulation_id=reg1["regulation"], code="CS102", title="x",
                       credits=3, part=CoursePart.PART_III, semester=1, tenant_id=reg1["tenant"])
        s.add(other)
        await s.flush()
        co2 = CO(course_id=other.id, code="CO1", statement="x", bloom=Bloom.K2,
                 tenant_id=reg1["tenant"])
        s.add(co2)
        await s.commit()
        foreign_co = co2.id
    await _login(client, seed["iqac1"])
    aid = await _assessment(client, course1["course"])
    r = await client.post(f"/assessments/{aid}/questions", json={
        "co_id": foreign_co, "number": "1", "max_marks": 5, "bloom": "k3"})
    assert r.status_code == 404


async def test_faculty_can_create_assessment(client, seed, reg1, course1, session_factory):
    from app.enums import Role
    from app.models import User
    from app.security import hash_password
    async with session_factory() as s:
        s.add(User(email="fac@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"]))
        await s.commit()
    await _login(client, "fac@alpha.edu")
    r = await client.post(f"/courses/{course1['course']}/assessments",
                          json={"kind": "assignment", "name": "A1", "term": "2024-ODD"})
    assert r.status_code == 201, r.text
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_assessments.py -v`
Expected: FAIL — 404 on `/courses/{id}/assessments`.

- [ ] **Step 4: Implement `backend/app/routers/assessments.py`**

```python
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import CO, Assessment, Course, Question
from app.schemas.assessment import (
    AssessmentIn, AssessmentOut, QuestionIn, QuestionOut,
)
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["assessments"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


@router.post("/courses/{course_id}/assessments", response_model=AssessmentOut,
             status_code=status.HTTP_201_CREATED)
async def create_assessment(course_id: int, body: AssessmentIn,
                            tenant_id: int = Depends(get_tenant_id),
                            session: AsyncSession = Depends(get_session),
                            _: object = Depends(_staff)) -> Assessment:
    await require_owned(session, Course, course_id, tenant_id)
    row = Assessment(course_id=course_id, kind=body.kind, name=body.name,
                     term=body.term, tenant_id=tenant_id)
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row


@router.get("/courses/{course_id}/assessments", response_model=list[AssessmentOut])
async def list_assessments(course_id: int,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           _: object = Depends(_staff)) -> list[Assessment]:
    await require_owned(session, Course, course_id, tenant_id)
    stmt = (scoped(select(Assessment), Assessment, tenant_id)
            .where(Assessment.course_id == course_id).order_by(Assessment.id))
    return list((await session.execute(stmt)).scalars().all())


@router.post("/assessments/{assessment_id}/questions", response_model=QuestionOut,
             status_code=status.HTTP_201_CREATED)
async def create_question(assessment_id: int, body: QuestionIn,
                          tenant_id: int = Depends(get_tenant_id),
                          session: AsyncSession = Depends(get_session),
                          _: object = Depends(_staff)) -> Question:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    co = await require_owned(session, CO, body.co_id, tenant_id)
    if co.course_id != assessment.course_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "CO not in assessment's course")
    row = Question(assessment_id=assessment_id, co_id=body.co_id, number=body.number,
                   max_marks=body.max_marks, bloom=body.bloom, tenant_id=tenant_id)
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row


@router.get("/assessments/{assessment_id}/questions", response_model=list[QuestionOut])
async def list_questions(assessment_id: int,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         _: object = Depends(_staff)) -> list[Question]:
    await require_owned(session, Assessment, assessment_id, tenant_id)
    stmt = (scoped(select(Question), Question, tenant_id)
            .where(Question.assessment_id == assessment_id).order_by(Question.id))
    return list((await session.execute(stmt)).scalars().all())
```

- [ ] **Step 5: Wire the router in `backend/app/main.py`**

Extend the routers import to include `assessments` and add `app.include_router(assessments.router)`.

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_assessments.py -v`
Expected: PASS (4 tests) — incl. 422 bad-kind, 404 foreign-CO, faculty create.

- [ ] **Step 7: Commit**

```bash
git add backend/app/schemas/assessment.py backend/app/routers/assessments.py backend/app/main.py backend/tests/test_assessments.py
git commit -m "feat: assessment + CO/Bloom-tagged question CRUD (faculty-writable)"
```

---

### Task 5: Marks upsert + grid-list router

**Files:**
- Create: `backend/app/schemas/marks.py`, `backend/app/routers/marks.py`
- Modify: `backend/app/main.py` (include marks router)
- Test: `backend/tests/test_marks.py`

**Interfaces:**
- Consumes: `Assessment, Question, Student, Enrollment, Mark, Course`; `require_owned, scoped, get_tenant_id, require_roles`.
- Produces:
  - schemas:
    - `MarkIn{question_id, student_id, marks: float}`
    - `MarkGridOut{questions: list[QuestionCell], students: list[StudentCell], marks: list[MarkCell]}` where `QuestionCell{id, number, max_marks}`, `StudentCell{id, roll_no, name}`, `MarkCell{question_id, student_id, marks}`.
    - `MarksBulkIn{items: list[MarkIn]}`
    - `MarksBulkResult{upserted: int}`
  - endpoints (roles **IQAC + HOD + FACULTY**), under `/assessments/{assessment_id}`:
    - `POST /marks` — bulk upsert `MarksBulkIn`; each item: question must belong to this assessment, student must be enrolled in the assessment's course (any term), `0 ≤ marks ≤ question.max_marks` → else 422 (out of range) / 404 (question/student not valid here). Returns `MarksBulkResult`.
    - `GET /marks` — the grid payload (`MarkGridOut`): enrolled students × this assessment's questions × stored marks.

- [ ] **Step 1: Create `backend/app/schemas/marks.py`**

```python
from pydantic import BaseModel, ConfigDict, Field


class MarkIn(BaseModel):
    question_id: int
    student_id: int
    marks: float = Field(ge=0)


class MarksBulkIn(BaseModel):
    items: list[MarkIn]


class MarksBulkResult(BaseModel):
    upserted: int


class QuestionCell(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    number: str
    max_marks: float


class StudentCell(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    roll_no: str
    name: str


class MarkCell(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    question_id: int
    student_id: int
    marks: float


class MarkGridOut(BaseModel):
    questions: list[QuestionCell]
    students: list[StudentCell]
    marks: list[MarkCell]
```

- [ ] **Step 2: Write the failing marks test**

Create `backend/tests/test_marks.py`:
```python
async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _setup(client, reg, course_id, co_id):
    """One enrolled student + one assessment with one 5-mark question. Returns ids."""
    sid = (await client.post(f"/regulations/{reg}/students",
           json={"roll_no": "22CS001", "name": "Asha"})).json()["id"]
    await client.post(f"/courses/{course_id}/enrollments",
                      json={"student_id": sid, "term": "2024-ODD"})
    aid = (await client.post(f"/courses/{course_id}/assessments",
           json={"kind": "internal_test", "name": "CT1", "term": "2024-ODD"})).json()["id"]
    qid = (await client.post(f"/assessments/{aid}/questions",
           json={"co_id": co_id, "number": "1", "max_marks": 5, "bloom": "k3"})).json()["id"]
    return sid, aid, qid


async def test_upsert_and_grid(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    r = await client.post(f"/assessments/{aid}/marks",
                          json={"items": [{"question_id": qid, "student_id": sid, "marks": 4}]})
    assert r.status_code == 200, r.text
    assert r.json()["upserted"] == 1
    # upsert again → same row updated
    await client.post(f"/assessments/{aid}/marks",
                      json={"items": [{"question_id": qid, "student_id": sid, "marks": 5}]})
    grid = (await client.get(f"/assessments/{aid}/marks")).json()
    assert [q["number"] for q in grid["questions"]] == ["1"]
    assert [s["roll_no"] for s in grid["students"]] == ["22CS001"]
    assert grid["marks"] == [{"question_id": qid, "student_id": sid, "marks": 5}]


async def test_marks_over_max_rejected(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    r = await client.post(f"/assessments/{aid}/marks",
                          json={"items": [{"question_id": qid, "student_id": sid, "marks": 6}]})
    assert r.status_code == 422


async def test_marks_for_unenrolled_student_rejected(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    other = (await client.post(f"/regulations/{reg1['regulation']}/students",
             json={"roll_no": "22CS002", "name": "Ravi"})).json()["id"]  # not enrolled
    r = await client.post(f"/assessments/{aid}/marks",
                          json={"items": [{"question_id": qid, "student_id": other, "marks": 3}]})
    assert r.status_code == 404


async def test_question_from_other_assessment_rejected(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    aid2 = (await client.post(f"/courses/{course1['course']}/assessments",
            json={"kind": "assignment", "name": "A1", "term": "2024-ODD"})).json()["id"]
    # qid belongs to aid, not aid2 → 404
    r = await client.post(f"/assessments/{aid2}/marks",
                          json={"items": [{"question_id": qid, "student_id": sid, "marks": 1}]})
    assert r.status_code == 404
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_marks.py -v`
Expected: FAIL — 404 on `/assessments/{id}/marks`.

- [ ] **Step 4: Implement `backend/app/routers/marks.py`**

```python
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Assessment, Enrollment, Mark, Question, Student
from app.schemas.marks import (
    MarkGridOut, MarksBulkIn, MarksBulkResult,
)
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["marks"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


async def _questions_of(session, assessment_id, tenant_id) -> dict[int, Question]:
    rows = (await session.execute(
        scoped(select(Question), Question, tenant_id)
        .where(Question.assessment_id == assessment_id)
    )).scalars().all()
    return {q.id: q for q in rows}


async def _enrolled_ids(session, course_id, tenant_id) -> set[int]:
    rows = (await session.execute(
        scoped(select(Enrollment.student_id), Enrollment, tenant_id)
        .where(Enrollment.course_id == course_id)
    )).scalars().all()
    return set(rows)


@router.post("/assessments/{assessment_id}/marks", response_model=MarksBulkResult)
async def upsert_marks(assessment_id: int, body: MarksBulkIn,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> MarksBulkResult:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    questions = await _questions_of(session, assessment_id, tenant_id)
    enrolled = await _enrolled_ids(session, assessment.course_id, tenant_id)
    for item in body.items:
        q = questions.get(item.question_id)
        if q is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND,
                                f"Question {item.question_id} not in this assessment")
        if item.student_id not in enrolled:
            raise HTTPException(status.HTTP_404_NOT_FOUND,
                                f"Student {item.student_id} not enrolled in this course")
        if item.marks > q.max_marks:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                                f"Marks {item.marks} exceed max {q.max_marks}")
    count = 0
    for item in body.items:
        existing = (await session.execute(
            scoped(select(Mark), Mark, tenant_id)
            .where(Mark.question_id == item.question_id,
                   Mark.student_id == item.student_id)
        )).scalar_one_or_none()
        if existing is not None:
            existing.marks = item.marks
        else:
            session.add(Mark(question_id=item.question_id, student_id=item.student_id,
                             marks=item.marks, tenant_id=tenant_id))
        count += 1
    await session.commit()
    return MarksBulkResult(upserted=count)


@router.get("/assessments/{assessment_id}/marks", response_model=MarkGridOut)
async def marks_grid(assessment_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> MarkGridOut:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    questions = list((await _questions_of(session, assessment_id, tenant_id)).values())
    questions.sort(key=lambda q: q.id)
    students = (await session.execute(
        scoped(select(Student), Student, tenant_id)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .where(Enrollment.course_id == assessment.course_id)
        .order_by(Student.roll_no)
    )).scalars().all()
    q_ids = [q.id for q in questions]
    marks = []
    if q_ids:
        marks = (await session.execute(
            scoped(select(Mark), Mark, tenant_id).where(Mark.question_id.in_(q_ids))
        )).scalars().all()
    return MarkGridOut(questions=questions, students=list(students), marks=list(marks))
```
Note: `_questions_of` / `_enrolled_ids` keep the two endpoints DRY and each function under the 50-line cap; file is ~110 lines, under the 400 route cap. Validation loop runs fully **before** any write so a bad item rejects the whole batch atomically (no partial commit).

- [ ] **Step 5: Wire the router in `backend/app/main.py`**

Extend the routers import to include `marks` and add `app.include_router(marks.router)`.

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_marks.py -v`
Expected: PASS (4 tests).

- [ ] **Step 7: Commit**

```bash
git add backend/app/schemas/marks.py backend/app/routers/marks.py backend/app/main.py backend/tests/test_marks.py
git commit -m "feat: marks bulk-upsert + grid endpoint (enrollment + max-marks guards)"
```

---

### Task 6: Excel import module — template generation + parse (pure, no DB)

**Files:**
- Create: `backend/app/imports/__init__.py`, `backend/app/imports/excel.py`
- Test: `backend/tests/test_excel_import.py`

**Interfaces:**
- Consumes: `openpyxl`. Pure functions — take plain dataclass-free dicts/tuples, return bytes / parsed rows. **No DB session, no FastAPI.**
- Produces (in `app.imports.excel`):
  - `build_template(assessment_name: str, questions: list[tuple[int, str, float]], students: list[tuple[int, str, str]]) -> bytes`
    where each question is `(question_id, number, max_marks)` and each student is `(student_id, roll_no, name)`. Returns `.xlsx` bytes. Header row: `["student_id", "roll_no", "name", <number> ...]`; a hidden/first column carries `student_id` so parse is id-safe; question columns are labeled by `number` with `max_marks` in a second header row.
  - `parse_marks(data: bytes, question_ids_by_number: dict[str, int], enrolled_student_ids: set[int]) -> tuple[list[tuple[int, int, float]], list[str]]`
    returns `(rows, errors)` where each row is `(question_id, student_id, marks)` and `errors` is a list of human-readable strings (unknown roll/student, non-numeric cell, marks < 0). Blank cells are skipped (not zero). Does **not** check max_marks (the route does, against the DB).

- [ ] **Step 1: Create `backend/app/imports/__init__.py`** (empty file)

- [ ] **Step 2: Write the failing round-trip test**

Create `backend/tests/test_excel_import.py`:
```python
from app.imports.excel import build_template, parse_marks


def _sample():
    questions = [(101, "1", 5.0), (102, "2", 10.0)]
    students = [(1, "22CS001", "Asha"), (2, "22CS002", "Ravi")]
    return questions, students


def test_build_template_is_openable_and_has_headers():
    import io
    from openpyxl import load_workbook
    questions, students = _sample()
    data = build_template("CT1", questions, students)
    wb = load_workbook(io.BytesIO(data))
    ws = wb.active
    # first three header cells + one column per question
    header = [c.value for c in ws[1]]
    assert header[:3] == ["student_id", "roll_no", "name"]
    assert "1" in header and "2" in header


def test_parse_round_trip_reads_filled_marks():
    import io
    from openpyxl import load_workbook
    questions, students = _sample()
    data = build_template("CT1", questions, students)
    wb = load_workbook(io.BytesIO(data))
    ws = wb.active
    # data rows start after the two header rows; fill marks for the two students
    # column order: student_id, roll_no, name, q"1", q"2"
    ws.cell(row=3, column=4, value=4)    # student 1, question "1"
    ws.cell(row=3, column=5, value=9)    # student 1, question "2"
    ws.cell(row=4, column=4, value=5)    # student 2, question "1"
    out = io.BytesIO()
    wb.save(out)
    rows, errors = parse_marks(out.getvalue(),
                               question_ids_by_number={"1": 101, "2": 102},
                               enrolled_student_ids={1, 2})
    assert errors == []
    assert (101, 1, 4.0) in rows and (102, 1, 9.0) in rows and (101, 2, 5.0) in rows
    # student 2 question "2" was blank → not emitted
    assert all(not (qid == 102 and sid == 2) for qid, sid, _ in rows)


def test_parse_reports_unknown_student_and_bad_cell():
    import io
    from openpyxl import load_workbook
    questions, students = _sample()
    data = build_template("CT1", questions, students)
    wb = load_workbook(io.BytesIO(data))
    ws = wb.active
    ws.cell(row=3, column=1, value=999)      # unknown student_id
    ws.cell(row=3, column=4, value="abc")    # non-numeric
    out = io.BytesIO()
    wb.save(out)
    rows, errors = parse_marks(out.getvalue(),
                               question_ids_by_number={"1": 101, "2": 102},
                               enrolled_student_ids={1, 2})
    assert len(errors) >= 1
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_excel_import.py -v`
Expected: FAIL — `ModuleNotFoundError: app.imports.excel`.

- [ ] **Step 4: Implement `backend/app/imports/excel.py`**

```python
"""Pure Excel helpers for the marks import round-trip. No DB, no FastAPI.

Template layout:
  row 1: student_id | roll_no | name | <q.number> ...
  row 2: (blank)    | (blank) | max: | <q.max_marks> ...
  row 3+: one row per student; question cells filled by faculty.
The student_id column (col 1) makes parsing id-safe regardless of row order.
"""
import io

from openpyxl import Workbook, load_workbook

_FIXED = ("student_id", "roll_no", "name")


def build_template(assessment_name, questions, students) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = (assessment_name or "marks")[:31]
    numbers = [num for (_qid, num, _mx) in questions]
    ws.append([*_FIXED, *numbers])
    ws.append(["", "", "max:", *[mx for (_qid, _num, mx) in questions]])
    for sid, roll, name in students:
        ws.append([sid, roll, name, *[None] * len(questions)])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def parse_marks(data, question_ids_by_number, enrolled_student_ids):
    wb = load_workbook(io.BytesIO(data), data_only=True)
    ws = wb.active
    header = [c.value for c in ws[1]]
    # map spreadsheet column index -> question_id, for columns after the fixed three
    col_to_qid: dict[int, int] = {}
    for idx, label in enumerate(header):
        if idx < len(_FIXED):
            continue
        qid = question_ids_by_number.get(str(label)) if label is not None else None
        if qid is not None:
            col_to_qid[idx] = qid
    rows: list[tuple[int, int, float]] = []
    errors: list[str] = []
    for r in range(3, ws.max_row + 1):
        cells = [c.value for c in ws[r]]
        if not cells or cells[0] in (None, ""):
            continue
        try:
            sid = int(cells[0])
        except (TypeError, ValueError):
            errors.append(f"Row {r}: invalid student_id {cells[0]!r}")
            continue
        if sid not in enrolled_student_ids:
            errors.append(f"Row {r}: student {sid} is not enrolled")
            continue
        for idx, qid in col_to_qid.items():
            if idx >= len(cells):
                continue
            val = cells[idx]
            if val is None or val == "":
                continue
            try:
                marks = float(val)
            except (TypeError, ValueError):
                errors.append(f"Row {r}, question {header[idx]}: '{val}' is not a number")
                continue
            if marks < 0:
                errors.append(f"Row {r}, question {header[idx]}: negative marks")
                continue
            rows.append((qid, sid, marks))
    return rows, errors
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_excel_import.py -v`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add backend/app/imports/__init__.py backend/app/imports/excel.py backend/tests/test_excel_import.py
git commit -m "feat: pure Excel marks template builder + parser (round-trip tested)"
```

---

### Task 7: Template download + import endpoints (wire Excel to marks)

**Files:**
- Modify: `backend/app/routers/marks.py` (add template + import endpoints)
- Modify: `backend/app/schemas/marks.py` (import result schema)
- Test: `backend/tests/test_marks_import_api.py`

**Interfaces:**
- Consumes: `app.imports.excel:build_template, parse_marks`; the marks router's existing `_questions_of`, `_enrolled_ids`; `Student`.
- Produces:
  - schema `MarksImportResult{upserted: int, errors: list[str]}`.
  - endpoints (IQAC + HOD + FACULTY), under `/assessments/{assessment_id}`:
    - `GET /marks/template` → `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` bytes (enrolled students × questions).
    - `POST /marks/import` (multipart `file`) → parse + validate (reuse the max-marks/enrolled guards) → upsert → `MarksImportResult`. Rows failing validation are reported in `errors`; valid rows are still upserted.

- [ ] **Step 1: Add the import-result schema to `backend/app/schemas/marks.py`**

Append:
```python
class MarksImportResult(BaseModel):
    upserted: int
    errors: list[str]
```

- [ ] **Step 2: Write the failing import-API test**

Create `backend/tests/test_marks_import_api.py`:
```python
import io

from openpyxl import load_workbook


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _setup(client, reg, course_id, co_id):
    sid = (await client.post(f"/regulations/{reg}/students",
           json={"roll_no": "22CS001", "name": "Asha"})).json()["id"]
    await client.post(f"/courses/{course_id}/enrollments",
                      json={"student_id": sid, "term": "2024-ODD"})
    aid = (await client.post(f"/courses/{course_id}/assessments",
           json={"kind": "internal_test", "name": "CT1", "term": "2024-ODD"})).json()["id"]
    qid = (await client.post(f"/assessments/{aid}/questions",
           json={"co_id": co_id, "number": "1", "max_marks": 5, "bloom": "k3"})).json()["id"]
    return sid, aid, qid


async def test_template_downloads_xlsx(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    r = await client.get(f"/assessments/{aid}/marks/template")
    assert r.status_code == 200
    assert "spreadsheetml" in r.headers["content-type"]
    wb = load_workbook(io.BytesIO(r.content))
    assert [c.value for c in wb.active[1]][:3] == ["student_id", "roll_no", "name"]


async def test_import_round_trip(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    # download template, fill student 1 question "1" = 4, re-upload
    tmpl = (await client.get(f"/assessments/{aid}/marks/template")).content
    wb = load_workbook(io.BytesIO(tmpl))
    ws = wb.active
    ws.cell(row=3, column=4, value=4)
    out = io.BytesIO()
    wb.save(out)
    files = {"file": ("marks.xlsx", out.getvalue(),
                      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = await client.post(f"/assessments/{aid}/marks/import", files=files)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["upserted"] == 1 and body["errors"] == []
    grid = (await client.get(f"/assessments/{aid}/marks")).json()
    assert grid["marks"] == [{"question_id": qid, "student_id": sid, "marks": 4}]


async def test_import_reports_over_max_and_skips_it(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    tmpl = (await client.get(f"/assessments/{aid}/marks/template")).content
    wb = load_workbook(io.BytesIO(tmpl))
    wb.active.cell(row=3, column=4, value=99)   # over max 5
    out = io.BytesIO()
    wb.save(out)
    files = {"file": ("marks.xlsx", out.getvalue(),
                      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = await client.post(f"/assessments/{aid}/marks/import", files=files)
    assert r.status_code == 200
    assert r.json()["upserted"] == 0 and len(r.json()["errors"]) == 1
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_marks_import_api.py -v`
Expected: FAIL — 404/405 on `/marks/template`.

- [ ] **Step 4: Implement the endpoints in `backend/app/routers/marks.py`**

Extend the imports at the top:
```python
from fastapi import File, Response, UploadFile
from sqlalchemy import select  # already imported
from app.imports.excel import build_template, parse_marks
from app.models import Student  # already imported
from app.schemas.marks import MarksImportResult  # extend existing marks import
```
Append the endpoints:
```python
_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


async def _enrolled_students(session, course_id, tenant_id) -> list[Student]:
    return list((await session.execute(
        scoped(select(Student), Student, tenant_id)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .where(Enrollment.course_id == course_id).order_by(Student.roll_no)
    )).scalars().all())


@router.get("/assessments/{assessment_id}/marks/template")
async def marks_template(assessment_id: int,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         _: object = Depends(_staff)) -> Response:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    questions = sorted((await _questions_of(session, assessment_id, tenant_id)).values(),
                       key=lambda q: q.id)
    students = await _enrolled_students(session, assessment.course_id, tenant_id)
    data = build_template(
        assessment.name,
        [(q.id, q.number, q.max_marks) for q in questions],
        [(s.id, s.roll_no, s.name) for s in students],
    )
    return Response(content=data, media_type=_XLSX, headers={
        "Content-Disposition": f'attachment; filename="assessment-{assessment_id}-marks.xlsx"'
    })


@router.post("/assessments/{assessment_id}/marks/import", response_model=MarksImportResult)
async def import_marks(assessment_id: int, file: UploadFile = File(...),
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> MarksImportResult:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    questions = await _questions_of(session, assessment_id, tenant_id)
    enrolled = await _enrolled_ids(session, assessment.course_id, tenant_id)
    by_number = {q.number: q.id for q in questions.values()}
    rows, errors = parse_marks(await file.read(), by_number, enrolled)
    count = 0
    for qid, sid, marks in rows:
        q = questions.get(qid)
        if q is None or marks > q.max_marks:
            errors.append(f"Student {sid}, question {qid}: marks {marks} invalid (max {q.max_marks if q else '?'})")
            continue
        existing = (await session.execute(
            scoped(select(Mark), Mark, tenant_id)
            .where(Mark.question_id == qid, Mark.student_id == sid)
        )).scalar_one_or_none()
        if existing is not None:
            existing.marks = marks
        else:
            session.add(Mark(question_id=qid, student_id=sid, marks=marks, tenant_id=tenant_id))
        count += 1
    await session.commit()
    return MarksImportResult(upserted=count, errors=errors)
```
Note: if this pushes `marks.py` past ~200 lines, extract the upsert-one-mark block into a shared `_upsert_mark(session, qid, sid, marks, tenant_id)` helper used by both `upsert_marks` (Task 5) and `import_marks`. Keep the module under the 400-line route cap regardless.

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_marks_import_api.py -v`
Expected: PASS (3 tests).

- [ ] **Step 6: Run the FULL backend suite + type/lint check**

```bash
cd backend
uv run pytest -q
uv run ruff check app tests
```
Expected: ALL PASS (Plan 1+2 suite + all Plan 3 tests), ruff clean. If `mypy` is configured, run `uv run mypy app`.

- [ ] **Step 7: Commit**

```bash
git add backend/app/routers/marks.py backend/app/schemas/marks.py backend/tests/test_marks_import_api.py
git commit -m "feat: marks Excel template download + import endpoints"
```

---

### Task 8: Frontend — marks grid editor + template/import

**Files:**
- Modify: `frontend/lib/api.ts`
- Create: `frontend/components/MarksGrid.tsx`, `frontend/components/MarksGrid.test.tsx`
- Create: `frontend/app/assessments/[id]/marks/page.tsx`

**Interfaces:**
- Consumes: backend `GET /assessments/{id}/marks`, `POST /assessments/{id}/marks`, `GET /assessments/{id}/marks/template`, `POST /assessments/{id}/marks/import`.
- Produces:
  - `api.getMarksGrid(assessmentId)`, `api.saveMarks(assessmentId, items)`, `api.marksTemplateUrl(assessmentId)`, `api.importMarks(assessmentId, file)`.
  - a pure `<MarksGrid>` (rows = students, cols = questions, cell = number `<input>` clamped 0..max, `onChange(questionId, studentId, marks)`); a page wiring load/edit/save + a template download link and an upload input.

- [ ] **Step 1: Extend `frontend/lib/api.ts`**

Add to the exported `api` object (keep existing entries):
```typescript
  getMarksGrid: (assessmentId: number) => req(`/assessments/${assessmentId}/marks`),
  saveMarks: (assessmentId: number,
              items: { question_id: number; student_id: number; marks: number }[]) =>
    req(`/assessments/${assessmentId}/marks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    }),
  marksTemplateUrl: (assessmentId: number) =>
    `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/assessments/${assessmentId}/marks/template`,
  importMarks: (assessmentId: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req(`/assessments/${assessmentId}/marks/import`, { method: "POST", body: fd });
  },
```
Note: `importMarks` sets no `Content-Type` so the browser adds the multipart boundary. `marksTemplateUrl` is a plain string used as an `<a href download>`.

- [ ] **Step 2: Create `frontend/components/MarksGrid.tsx`** (pure, testable)

```tsx
"use client";

export type Question = { id: number; number: string; max_marks: number };
export type Student = { id: number; roll_no: string; name: string };
export type Mark = { question_id: number; student_id: number; marks: number };

export function MarksGrid({
  questions, students, marks, onChange,
}: {
  questions: Question[];
  students: Student[];
  marks: Mark[];
  onChange: (questionId: number, studentId: number, marks: number) => void;
}) {
  const markOf = (qId: number, sId: number) =>
    marks.find((m) => m.question_id === qId && m.student_id === sId)?.marks ?? "";

  return (
    <table className="border-collapse text-sm">
      <thead>
        <tr>
          <th className="border p-2 text-left">Roll \ Q</th>
          {questions.map((q) => (
            <th key={q.id} className="border p-2">{q.number}<br />/{q.max_marks}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {students.map((s) => (
          <tr key={s.id}>
            <th className="border p-2 text-left">{s.roll_no}</th>
            {questions.map((q) => (
              <td key={q.id} className="border p-1 text-center">
                <input
                  type="number" min={0} max={q.max_marks} step="0.5"
                  className="w-16 text-center"
                  aria-label={`${s.roll_no}-${q.number}`}
                  value={markOf(q.id, s.id)}
                  onChange={(e) =>
                    onChange(q.id, s.id, e.target.value === "" ? 0 : Number(e.target.value))}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

- [ ] **Step 3: Write the failing component test**

Create `frontend/components/MarksGrid.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MarksGrid } from "./MarksGrid";

describe("MarksGrid", () => {
  it("renders a mark input per student×question with the stored value", () => {
    render(
      <MarksGrid
        questions={[{ id: 10, number: "1", max_marks: 5 }]}
        students={[{ id: 1, roll_no: "22CS001", name: "Asha" }]}
        marks={[{ question_id: 10, student_id: 1, marks: 4 }]}
        onChange={vi.fn()}
      />
    );
    const cell = screen.getByLabelText("22CS001-1") as HTMLInputElement;
    expect(cell.value).toBe("4");
    expect(cell.max).toBe("5");
  });
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run MarksGrid`
Expected: PASS. (Before Step 2 exists it FAILs module-not-found — that is the red state.)

- [ ] **Step 5: Create the page `frontend/app/assessments/[id]/marks/page.tsx`**

```tsx
"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { MarksGrid, type Question, type Student, type Mark } from "@/components/MarksGrid";

type Grid = { questions: Question[]; students: Student[]; marks: Mark[] };

export default function MarksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const assessmentId = Number(id);
  const [grid, setGrid] = useState<Grid>({ questions: [], students: [], marks: [] });
  const [status, setStatus] = useState("");

  const load = useCallback(() => api.getMarksGrid(assessmentId), [assessmentId]);

  useEffect(() => {
    let active = true;
    load().then((g) => { if (active) setGrid(g); }).catch(() => {});
    return () => { active = false; };
  }, [load]);

  async function onChange(questionId: number, studentId: number, marks: number) {
    await api.saveMarks(assessmentId, [{ question_id: questionId, student_id: studentId, marks }]);
    setGrid(await load());
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await api.importMarks(assessmentId, file);
    setStatus(`Imported ${res.upserted}; ${res.errors.length} error(s)`);
    setGrid(await load());
  }

  return (
    <main className="mx-auto mt-12 max-w-4xl">
      <h1 className="text-xl font-semibold">Marks Entry</h1>
      <div className="mt-2 flex items-center gap-4 text-sm">
        <a className="underline" href={api.marksTemplateUrl(assessmentId)} download>
          Download Excel template
        </a>
        <label className="cursor-pointer underline">
          Upload filled template
          <input type="file" accept=".xlsx" className="hidden" onChange={onUpload} />
        </label>
        {status && <span className="text-gray-600">{status}</span>}
      </div>
      <div className="mt-4 overflow-x-auto">
        <MarksGrid {...grid} onChange={onChange} />
      </div>
    </main>
  );
}
```

- [ ] **Step 6: Run frontend tests + type/lint check**

```bash
cd frontend
npx vitest run
npx tsc --noEmit
npx eslint .
```
Expected: Vitest PASS (all suites), `tsc` clean, eslint clean.

- [ ] **Step 7: Commit**

```bash
git add frontend/lib/api.ts frontend/components/MarksGrid.tsx frontend/components/MarksGrid.test.tsx "frontend/app/assessments/[id]/marks/page.tsx"
git commit -m "feat: marks grid editor with Excel template download + import"
```

---

### Task 9: Golden-path verification + docs

**Files:**
- Modify: `backend/scripts/seed_demo.py` (extend demo with an assessment + questions + enrollment)
- Modify: `PROJECT.md`

- [ ] **Step 1: Extend `backend/scripts/seed_demo.py`**

After the CO-PO/CO-PSO seed block (before the final `await s.commit()`), add a student, an enrollment, an assessment, and two questions so the marks grid has data. Add the imports `Assessment, Enrollment, Mark, Question, Student` and `AssessmentKind` at the top, then insert before the commit:
```python
        student = Student(regulation_id=reg.id, roll_no="22CS001", name="Asha",
                          tenant_id=cid)
        s.add(student)
        await s.flush()
        s.add(Enrollment(student_id=student.id, course_id=course.id,
                         term="2024-ODD", tenant_id=cid))
        assessment = Assessment(course_id=course.id, kind=AssessmentKind.INTERNAL_TEST,
                                name="CT1", term="2024-ODD", tenant_id=cid)
        s.add(assessment)
        await s.flush()
        q1 = Question(assessment_id=assessment.id, co_id=co1.id, number="1",
                      max_marks=5, bloom=Bloom.K3, tenant_id=cid)
        q2 = Question(assessment_id=assessment.id, co_id=co2.id, number="2",
                      max_marks=10, bloom=Bloom.K4, tenant_id=cid)
        s.add_all([q1, q2])
        await s.flush()
        s.add(Mark(question_id=q1.id, student_id=student.id, marks=4, tenant_id=cid))
```
And add a print line at the end: `print(f"  Marks     : http://localhost:3000/assessments/{assessment.id}/marks")`.

- [ ] **Step 2: Manual golden-path check (DAK finish-line)**

Wipe + reseed and drive the UI (three terminals):
```bash
docker compose up -d db
cd backend && uv run alembic downgrade base && uv run alembic upgrade head && uv run python -m scripts.seed_demo
cd backend && uv run uvicorn app.main:app --reload    # terminal 2
cd frontend && npm run dev                            # terminal 3
```
Signed in as `iqac@demo.edu` / `pw`: open the printed `/assessments/<id>/marks` URL, confirm the grid shows the enrolled student and two questions with the seeded mark; edit a cell → confirm it persists on reload; click **Download Excel template**, fill a cell, **Upload** it → confirm the status line and the grid update. Log in as college 2 (`iqac@beta.edu`, seed a college-2 tenant first or confirm 404) and verify college 1's assessment is not visible.

- [ ] **Step 3: Update `PROJECT.md`**

In "Current State" add a dated entry: Plan 3 (Assessment & Marks Import) complete — Student/Enrollment/Assessment/Question/Mark models + CRUD, bulk marks upsert + grid, Excel template/import round-trip, marks-grid frontend; note test counts. Advance the roadmap pointer: `(3) Assessment & Marks Import ✅ → (4) Attainment Engine ← next`.

- [ ] **Step 4: Commit**

```bash
git add backend/scripts/seed_demo.py PROJECT.md
git commit -m "docs: mark Plan 3 (Assessment & Marks Import) complete + extend demo seed"
```

- [ ] **Step 5: Update project memory**

Update `~/.claude/projects/C--Users-yasee-projects-obe/memory/obe-platform-project.md`: set Progress to include Plan 3 complete, and change **Next** to Plan 4 (Attainment Engine — pure `co_attainment` / `po_rollup` functions consuming `Mark` rows + `AttainmentConfig`). (Memory files live outside the repo; edit directly, no commit.)

---

## Self-Review

**1. Spec coverage (against `2026-07-02-obe-platform-mvp-design.md`):**
- §4 "Student, Enrollment (student↔course↔term)" → Tasks 1–3 (`Student` under regulation; `Enrollment(student_id, course_id, term)` with same-regulation guard). ✅
- §4 "Assessment (internal test / assignment / end-sem) → Question (max marks, tagged CO + Bloom) → Mark (student × question)" → Tasks 1, 4, 5 (`AssessmentKind` enum; `Question` tags `co_id`+`bloom`+`max_marks`; `Mark(question_id, student_id, marks)`). ✅
- §8 data flow steps 1–3 "faculty defines assessment + questions → generate Excel template → fill offline → parse+validate → Mark rows; in-app grid for fixes" → Tasks 4 (define), 6–7 (template/parse/validate/import), 5 + 8 (grid). ✅
- §7.2 `imports` module "template generation, parse, validation, grid-patch" → Tasks 6–7 (pure `app.imports.excel`, wired by the marks router). ✅
- §7.1 tenancy injected-not-remembered + `tenant_id` per row → every model uses `TenantMixin`; every route uses `get_tenant_id` + `scoped` + `require_owned`; cross-tenant tests in Tasks 2, and the manual college-2 check in Task 9. ✅
- §7.3 "the marks grid (spreadsheet-like editor)" key custom surface → Task 8. ✅
- §9 testing: per-router tests + validation edges (bad kind, over-max, unenrolled, foreign-CO/assessment) + import round-trip incl. malformed/misaligned (unknown student, non-numeric) → Tasks 4–7. ✅
- Faculty role reaches assessment/question/marks routes per §2/§8 → Tasks 4, 5, 7 add `Role.FACULTY`; student roster + enrollments stay IQAC+HOD → Tasks 2, 3. ✅

**Explicitly deferred (named, not gaps):** attainment computation (`co_attainment`, `po_rollup`, `COAttainment`/`POAttainment`, `AttainmentConfig`) → Plan 4; `CQIAction` + agent → Plan 5; reports/PDF export → Plan 6. Assessment/Question/Enrollment **edit/delete** endpoints are not built (MVP is create + list + upsert marks); if editing surfaces as a need, add a focused task. The security backlog (login enumeration, per-tenant code uniqueness, `college_id` CHECK, `/org` auth guard, CSRF) stays its dedicated pass; new Plan 3 tables already carry per-parent uniqueness. The staff-user-creation gap (no API to make Faculty/HOD/IQAC users) remains — new tenants bootstrapped via `seed_demo.py`, tracked in PROJECT.md.

**2. Placeholder scan:** No "TBD / handle edge cases / similar to Task N". Every code step shows complete code; the private helpers (`_questions_of`, `_enrolled_ids`, `_enrolled_students`, `build_template`, `parse_marks`) are fully written. Deferrals are each named with their destination plan.

**3. Type consistency:** `require_owned(session, model, obj_id, tenant_id)` used with the same 4-arg shape everywhere (Tasks 2–7), matching Plans 1–2. `scoped(select(Model), Model, tenant_id)` matches the established signature. Schema names (`StudentIn/Out`, `EnrollmentIn/Out`, `AssessmentIn/Out`, `QuestionIn/Out`, `MarkIn`, `MarksBulkIn`, `MarksBulkResult`, `MarkGridOut`, `QuestionCell`, `StudentCell`, `MarkCell`, `MarksImportResult`) are used identically across schema, router, and test files. Enum wire values (`"internal_test"`, `"k3"`) match between `enums.py`, schemas, and tests. `build_template(name, questions, students)` and `parse_marks(data, question_ids_by_number, enrolled_student_ids)` signatures match between Task 6 definition, Task 7 caller, and the Task 6 tests. The marks grid payload keys (`questions`/`students`/`marks`, each with `question_id`/`student_id`/`marks`) match between `MarkGridOut` (Task 5), the frontend `Grid` type (Task 8), and the assertions in `test_marks.py`. The upsert endpoint returns `MarksBulkResult{upserted}` (200) consistently between router and test.
