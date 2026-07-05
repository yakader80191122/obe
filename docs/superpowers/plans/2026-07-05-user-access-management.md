# User & Access Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Staff user management (role-hierarchy create/list/deactivate/reset), college-admin bootstrap, faculty↔course assignment, inactive-user login rejection, and a frontend auth guard — so the platform is operable without seed scripts.

**Architecture:** A `users` router (tenant-scoped create/list/patch with a role hierarchy) + a college-admin bootstrap endpoint on `colleges.py` + a `CourseAssignment` model & router, all following existing tenancy patterns; `get_current_user` gains an `is_active` gate; a frontend Users & Access page + an AuthGuard that redirects to `/login` on 401.

**Tech Stack:** Python 3.12, FastAPI, SQLAlchemy 2 async, Alembic, Pydantic v2, pytest (SQLite in-memory); Next.js 16 + React 19 + TS + Vitest. Extend, don't re-scaffold.

## Global Constraints

- Python 3.12+, Node 20+, Postgres 16+ — DAK floor.
- Multi-tenancy: every tenant-scoped query via `scoped(...)`; nested routes `require_owned` the parent first → cross-tenant/unknown = 404. Super Admin has NO tenant scope (`get_tenant_id` 403s it) — its endpoints (college-admin bootstrap) take an explicit `college_id` path param instead.
- **Role hierarchy (verbatim):** Super Admin → creates IQAC (per college); IQAC → creates HOD or FACULTY; HOD → creates FACULTY. A creator may only create roles strictly below it; any other target role → **403**. `college_id` on staff-create is ALWAYS the creator's tenant — never read from the request body.
- **Passwords** hashed via `app.security.hash_password`. Duplicate email on create → **409** (pre-check by email).
- **Soft deactivation:** `User.is_active` (default true). `get_current_user` rejects an inactive user with **401** using the SAME "Not authenticated" message as an unknown session (no account-state leak). IQAC **cannot deactivate itself** → 422.
- **`CourseAssignment`** targets a `FACULTY` user in the same tenant; assigning a non-FACULTY user → **422**. Unique `(user_id, course_id)`.
- **DB integrity:** `User` CHECK `role='super_admin' OR college_id IS NOT NULL` (name `ck_user_college_required`), added with the `is_active` column in one migration (server_default backfills existing rows).
- **Deferred (NOT in this plan):** faculty-write enforcement (Plan 14); email invite/reset (Plan 14); outcome/course create-forms (Plan 8).
- File caps: function 50, router/service 400, model/schema ~200. Lint/type: `uv run ruff check app tests` / `uv run mypy app` (pre-existing openpyxl/passlib stub notes only — verify by CATEGORY, not count: no `attr-defined`/`assignment`/`call-arg` in new code). Tests: `.venv/Scripts/python -m pytest`. TDD; one commit per task.

**Enum note:** the `Role` enum column uses `values_callable` (stores `.value` like "iqac") — see `app/models/user.py`. New models with enum columns should match the neighbor pattern; `CourseAssignment` has no enum column.

---

## File Structure

```
backend/
  app/
    models/
      user.py            # MODIFY: add is_active + ck_user_college_required
      access.py          # CREATE: CourseAssignment
      __init__.py        # MODIFY: register CourseAssignment
    auth.py              # MODIFY: reject inactive users
    schemas/
      users.py           # CREATE: UserCreateIn/UserOut/UserPatchIn/CollegeAdminIn
      access.py          # CREATE: CourseAssignmentIn/Out
    routers/
      colleges.py        # MODIFY: POST /colleges/{id}/admin (bootstrap IQAC)
      users.py           # CREATE: /users create/list/patch (role hierarchy)
      assignments.py     # CREATE: /courses/{id}/faculty assign/list/delete
    main.py              # MODIFY: include users + assignments routers
  scripts/seed_demo.py   # MODIFY (Task 7): add a demo HOD + assign demo faculty
  tests/
    test_models_access.py     # CREATE
    test_auth_active.py        # CREATE
    test_users_api.py          # CREATE (bootstrap + role matrix + patch)
    test_assignments_api.py    # CREATE
frontend/
  lib/api.ts             # MODIFY: user + assignment calls
  components/AuthGuard.tsx     # CREATE
  components/UserAdmin.test.tsx# CREATE
  app/users/page.tsx     # CREATE: Users & Access page
  app/layout.tsx (or a client wrapper)  # MODIFY: mount AuthGuard
```

---

### Task 1: `User.is_active` + CHECK + `CourseAssignment` + migration

**Files:** Modify `backend/app/models/user.py`, `backend/app/models/__init__.py`; Create `backend/app/models/access.py`, `backend/tests/test_models_access.py`; Migration.

**Interfaces:**
- Produces: `User.is_active: bool`; `CourseAssignment(user_id:int, course_id:int)` model.

- [ ] **Step 1: Write the failing test** — `backend/tests/test_models_access.py`:

```python
import pytest
from sqlalchemy.exc import IntegrityError

from app.enums import Bloom, CoursePart, Role
from app.models import CourseAssignment, Course, User


@pytest.mark.asyncio
async def test_user_is_active_defaults_true(session_factory, seed):
    async with session_factory() as s:
        u = User(email="x@alpha.edu", password_hash="h", role=Role.FACULTY,
                 college_id=seed["c1"])
        s.add(u)
        await s.commit()
        await s.refresh(u)
    assert u.is_active is True


@pytest.mark.asyncio
async def test_course_assignment_unique(session_factory, reg1):
    tid = reg1["tenant"]
    async with session_factory() as s:
        c = Course(regulation_id=reg1["regulation"], code="CS1", title="x", credits=4,
                   part=CoursePart.PART_III, semester=1, tenant_id=tid)
        u = User(email="f@alpha.edu", password_hash="h", role=Role.FACULTY, college_id=tid)
        s.add_all([c, u]); await s.flush()
        s.add(CourseAssignment(user_id=u.id, course_id=c.id, tenant_id=tid))
        await s.commit()
        cid, uid = c.id, u.id
    with pytest.raises(IntegrityError):
        async with session_factory() as s:
            s.add(CourseAssignment(user_id=uid, course_id=cid, tenant_id=tid))
            await s.commit()
```

- [ ] **Step 2: Run — FAIL** (`ImportError: CourseAssignment`, no `is_active`).
Run: `cd backend && .venv/Scripts/python -m pytest tests/test_models_access.py -v`

- [ ] **Step 3: Modify `User`** — in `backend/app/models/user.py`, add `CheckConstraint`, `Boolean` to the sqlalchemy imports, add `__table_args__` and the column:

```python
from sqlalchemy import Boolean, CheckConstraint
# ...
class User(Base, TimestampMixin):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role = 'super_admin' OR college_id IS NOT NULL",
                        name="ck_user_college_required"),
    )
    # ...existing columns...
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
```

- [ ] **Step 4: Create `CourseAssignment`** — `backend/app/models/access.py`:

```python
from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class CourseAssignment(Base, TenantMixin, TimestampMixin):
    __tablename__ = "course_assignments"
    __table_args__ = (UniqueConstraint("user_id", "course_id", name="uq_course_assignment"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
```

Register in `backend/app/models/__init__.py` (import + `__all__`).

- [ ] **Step 5: Run — PASS.**

- [ ] **Step 6: Migration** — autogenerate `add user.is_active + ck_user_college_required + course_assignments`. Verify: `is_active` added with `server_default="true"`; the CHECK is added; `course_assignments` created; downgrade drops them. Round-trip `upgrade → downgrade -1 → upgrade`.
Run: `cd backend && .venv/Scripts/python -m alembic revision --autogenerate -m "user is_active + college check + course_assignments"`

- [ ] **Step 7: Lint + commit.**
```bash
git add backend/app/models backend/tests/test_models_access.py backend/alembic/versions
git commit -m "feat: User.is_active + college_id CHECK + CourseAssignment model + migration"
```

---

### Task 2: reject inactive users at auth

**Files:** Modify `backend/app/auth.py`; Test `backend/tests/test_auth_active.py`.

**Interfaces:** Consumes `User.is_active` (Task 1). Produces: `get_current_user` 401s inactive users.

- [ ] **Step 1: Failing test** — `backend/tests/test_auth_active.py`:

```python
import pytest

from app.enums import Role
from app.models import User
from app.security import hash_password
from tests.conftest import login


@pytest.mark.asyncio
async def test_inactive_user_cannot_use_session(client, session_factory, seed):
    async with session_factory() as s:
        s.add(User(email="ghost@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.IQAC, college_id=seed["c1"], is_active=True))
        await s.commit()
    await login(client, "ghost@alpha.edu")           # active -> works
    assert (await client.get("/auth/me")).status_code == 200
    async with session_factory() as s:
        u = (await s.execute(
            __import__("sqlalchemy").select(User).where(User.email == "ghost@alpha.edu")
        )).scalar_one()
        u.is_active = False
        await s.commit()
    # existing session cookie now rejected
    assert (await client.get("/auth/me")).status_code == 401
```

(Implementer: use a clean `from sqlalchemy import select` at the top, not the inline `__import__`.)

- [ ] **Step 2: Run — FAIL** (returns 200; inactive not yet rejected).

- [ ] **Step 3: Implement** — in `backend/app/auth.py`, after fetching the user:

```python
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return user
```

(Replace the existing `if user is None:` block with the combined check.)

- [ ] **Step 4: Run — PASS. Step 5: commit.**
```bash
git add backend/app/auth.py backend/tests/test_auth_active.py
git commit -m "feat: reject inactive users at authentication (401)"
```

---

### Task 3: User schemas + college-admin bootstrap + `/users` router

**Files:** Create `backend/app/schemas/users.py`, `backend/app/routers/users.py`; Modify `backend/app/routers/colleges.py`, `backend/app/main.py`; Test `backend/tests/test_users_api.py`.

**Interfaces:**
- Consumes: `User`, `Role`, `College`, `hash_password`, tenancy helpers, `get_current_user`.
- Produces: `UserOut`, `UserCreateIn`, `UserPatchIn`, `CollegeAdminIn`; the `users` router; `POST /colleges/{id}/admin`.

- [ ] **Step 1: Failing test** — `backend/tests/test_users_api.py`:

```python
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_super_admin_bootstraps_iqac(client, seed):
    await login(client, "admin@obe.io")
    r = await client.post(f"/colleges/{seed['c1']}/admin",
                          json={"email": "newiqac@alpha.edu", "password": "pw"})
    assert r.status_code == 201, r.text
    assert r.json()["role"] == "iqac" and r.json()["college_id"] == seed["c1"]
    # that IQAC can log in
    assert (await client.post("/auth/login",
            json={"email": "newiqac@alpha.edu", "password": "pw"})).status_code == 200


@pytest.mark.asyncio
async def test_bootstrap_requires_super_admin(client, seed):
    await login(client, "iqac@alpha.edu")
    r = await client.post(f"/colleges/{seed['c1']}/admin",
                          json={"email": "x@alpha.edu", "password": "pw"})
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_iqac_creates_faculty_but_not_iqac(client, seed):
    await login(client, "iqac@alpha.edu")
    ok = await client.post("/users", json={"email": "fac@alpha.edu", "password": "pw",
                                           "role": "faculty"})
    assert ok.status_code == 201 and ok.json()["college_id"] == seed["c1"]
    bad = await client.post("/users", json={"email": "i2@alpha.edu", "password": "pw",
                                            "role": "iqac"})
    assert bad.status_code == 403


@pytest.mark.asyncio
async def test_create_ignores_body_college_id(client, seed):
    await login(client, "iqac@alpha.edu")
    r = await client.post("/users", json={"email": "f2@alpha.edu", "password": "pw",
                                          "role": "faculty", "college_id": seed["c2"]})
    assert r.status_code == 201 and r.json()["college_id"] == seed["c1"]  # forced to tenant


@pytest.mark.asyncio
async def test_faculty_cannot_create(client, seed, session_factory):
    from app.enums import Role
    from app.models import User
    from app.security import hash_password
    async with session_factory() as s:
        s.add(User(email="f@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=seed["c1"]))
        await s.commit()
    await login(client, "f@alpha.edu")
    r = await client.post("/users", json={"email": "z@alpha.edu", "password": "pw",
                                          "role": "faculty"})
    assert r.status_code == 403


@pytest.mark.asyncio
async def test_duplicate_email_409(client, seed):
    await login(client, "iqac@alpha.edu")
    await client.post("/users", json={"email": "dup@alpha.edu", "password": "pw",
                                      "role": "faculty"})
    r = await client.post("/users", json={"email": "dup@alpha.edu", "password": "pw",
                                          "role": "faculty"})
    assert r.status_code == 409


@pytest.mark.asyncio
async def test_patch_deactivate_and_cannot_deactivate_self(client, seed, session_factory):
    await login(client, "iqac@alpha.edu")
    created = (await client.post("/users", json={"email": "d@alpha.edu", "password": "pw",
                                                 "role": "faculty"})).json()
    r = await client.patch(f"/users/{created['id']}", json={"is_active": False})
    assert r.status_code == 200 and r.json()["is_active"] is False
    # self-deactivation blocked
    me = (await client.get("/auth/me")).json()
    self_r = await client.patch(f"/users/{me['id']}", json={"is_active": False})
    assert self_r.status_code == 422


@pytest.mark.asyncio
async def test_list_users_tenant_scoped(client, seed):
    await login(client, "iqac@beta.edu")
    r = await client.get("/users")
    assert r.status_code == 200
    assert all(u["college_id"] == seed["c2"] for u in r.json())
```

- [ ] **Step 2: Run — FAIL** (routes absent).

- [ ] **Step 3: Schemas** — `backend/app/schemas/users.py`:

```python
from pydantic import BaseModel, ConfigDict, EmailStr

from app.enums import Role


class CollegeAdminIn(BaseModel):
    email: EmailStr
    password: str


class UserCreateIn(BaseModel):
    email: EmailStr
    password: str
    role: Role
    # college_id is intentionally NOT accepted — it is forced to the creator's tenant.


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    role: Role
    college_id: int | None
    is_active: bool


class UserPatchIn(BaseModel):
    is_active: bool | None = None
    password: str | None = None
```

Note: `UserCreateIn` deliberately omits `college_id`; a client that sends it is ignored by pydantic (extra fields). The `test_create_ignores_body_college_id` test confirms the forced tenant.

- [ ] **Step 4: Bootstrap endpoint** — in `backend/app/routers/colleges.py`, add (imports: `HTTPException`, `select` already or add, `Role`, `User`, `hash_password`, `CollegeAdminIn`, `UserOut`):

```python
@router.post("/{college_id}/admin", response_model=UserOut,
             status_code=status.HTTP_201_CREATED)
async def create_college_admin(
    college_id: int, body: CollegeAdminIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> User:
    college = await session.get(College, college_id)
    if college is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "College not found")
    dup = (await session.execute(select(User).where(User.email == body.email))).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already exists")
    user = User(email=body.email, password_hash=hash_password(body.password),
                role=Role.IQAC, college_id=college_id)
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user
```

- [ ] **Step 5: Users router** — `backend/app/routers/users.py`:

```python
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.db import get_session
from app.enums import Role
from app.models import User
from app.schemas.users import UserCreateIn, UserOut, UserPatchIn
from app.security import hash_password
from app.tenancy import get_tenant_id, require_roles, scoped

router = APIRouter(prefix="/users", tags=["users"])
_managers = require_roles(Role.IQAC, Role.HOD)

_CAN_CREATE: dict[Role, set[Role]] = {
    Role.IQAC: {Role.HOD, Role.FACULTY},
    Role.HOD: {Role.FACULTY},
}


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def create_user(body: UserCreateIn,
                      tenant_id: int = Depends(get_tenant_id),
                      session: AsyncSession = Depends(get_session),
                      creator: User = Depends(_managers)) -> User:
    if body.role not in _CAN_CREATE.get(creator.role, set()):
        raise HTTPException(status.HTTP_403_FORBIDDEN,
                            f"{creator.role.value} cannot create {body.role.value}")
    dup = (await session.execute(select(User).where(User.email == body.email))).scalar_one_or_none()
    if dup is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already exists")
    user = User(email=body.email, password_hash=hash_password(body.password),
                role=body.role, college_id=tenant_id)   # forced to tenant
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


@router.get("", response_model=list[UserOut])
async def list_users(tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_managers)) -> list[User]:
    stmt = select(User).where(User.college_id == tenant_id).order_by(User.id)
    return list((await session.execute(stmt)).scalars().all())


@router.patch("/{user_id}", response_model=UserOut)
async def patch_user(user_id: int, body: UserPatchIn,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     manager: User = Depends(require_roles(Role.IQAC))) -> User:
    user = (await session.execute(
        select(User).where(User.id == user_id, User.college_id == tenant_id)
    )).scalar_one_or_none()
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if body.is_active is False and user.id == manager.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                            "Cannot deactivate yourself")
    if body.is_active is not None:
        user.is_active = body.is_active
    if body.password is not None:
        user.password_hash = hash_password(body.password)
    await session.commit()
    await session.refresh(user)
    return user
```

(`User.college_id` is the tenant column for users — users are not `TenantMixin`; they carry `college_id`. So scope user queries by `User.college_id == tenant_id`, NOT `scoped(...)`.)

Then in `backend/app/main.py`: include `users.router` after `colleges`/`org`.

- [ ] **Step 6: Run — PASS. Step 7: full suite + mypy + ruff + commit.**
```bash
git add backend/app/schemas/users.py backend/app/routers/users.py backend/app/routers/colleges.py backend/app/main.py backend/tests/test_users_api.py
git commit -m "feat: user management (college-admin bootstrap + role-hierarchy CRUD)"
```

---

### Task 4: Faculty↔course assignment router

**Files:** Create `backend/app/schemas/access.py`, `backend/app/routers/assignments.py`; Modify `backend/app/main.py`; Test `backend/tests/test_assignments_api.py`.

**Interfaces:**
- Consumes: `CourseAssignment`, `Course`, `User`, `Role`, tenancy helpers.
- Produces: `CourseAssignmentIn{user_id}`, `CourseAssignmentOut{id,user_id,email}`; router with assign/list/delete under `/courses/{course_id}/faculty`.

- [ ] **Step 1: Failing test** — `backend/tests/test_assignments_api.py`:

```python
import pytest

from app.enums import Bloom, CoursePart, Role
from app.models import Course, User
from app.security import hash_password
from tests.conftest import login


async def _course_and_faculty(session_factory, reg):
    tid = reg["tenant"]
    async with session_factory() as s:
        c = Course(regulation_id=reg["regulation"], code="CS1", title="x", credits=4,
                   part=CoursePart.PART_III, semester=1, tenant_id=tid)
        fac = User(email="fac@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.FACULTY, college_id=tid)
        hod = User(email="hoduser@alpha.edu", password_hash=hash_password("pw"),
                   role=Role.HOD, college_id=tid)
        s.add_all([c, fac, hod]); await s.commit()
        return c.id, fac.id, hod.id


@pytest.mark.asyncio
async def test_assign_and_list_and_delete(client, reg1, session_factory):
    cid, fid, _ = await _course_and_faculty(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    r = await client.post(f"/courses/{cid}/faculty", json={"user_id": fid})
    assert r.status_code == 201, r.text
    lst = await client.get(f"/courses/{cid}/faculty")
    assert any(a["user_id"] == fid and a["email"] == "fac@alpha.edu" for a in lst.json())
    d = await client.delete(f"/courses/{cid}/faculty/{fid}")
    assert d.status_code == 204
    assert (await client.get(f"/courses/{cid}/faculty")).json() == []


@pytest.mark.asyncio
async def test_assign_non_faculty_422(client, reg1, session_factory):
    cid, _, hodid = await _course_and_faculty(session_factory, reg1)
    await login(client, "iqac@alpha.edu")
    r = await client.post(f"/courses/{cid}/faculty", json={"user_id": hodid})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_assign_cross_tenant_404(client, reg1, session_factory, seed):
    cid, fid, _ = await _course_and_faculty(session_factory, reg1)
    await login(client, "iqac@beta.edu")
    r = await client.post(f"/courses/{cid}/faculty", json={"user_id": fid})
    assert r.status_code == 404
```

- [ ] **Step 2: Run — FAIL.**

- [ ] **Step 3: Schemas** — `backend/app/schemas/access.py`:

```python
from pydantic import BaseModel


class CourseAssignmentIn(BaseModel):
    user_id: int


class CourseAssignmentOut(BaseModel):
    id: int
    user_id: int
    email: str
```

- [ ] **Step 4: Router** — `backend/app/routers/assignments.py`:

```python
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Course, CourseAssignment, User
from app.schemas.access import CourseAssignmentIn, CourseAssignmentOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["assignments"])
_managers = require_roles(Role.IQAC, Role.HOD)
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


@router.post("/courses/{course_id}/faculty", response_model=CourseAssignmentOut,
             status_code=status.HTTP_201_CREATED)
async def assign_faculty(course_id: int, body: CourseAssignmentIn,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         _: object = Depends(_managers)) -> CourseAssignmentOut:
    await require_owned(session, Course, course_id, tenant_id)
    user = (await session.execute(
        select(User).where(User.id == body.user_id, User.college_id == tenant_id)
    )).scalar_one_or_none()
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.role != Role.FACULTY:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "User is not faculty")
    existing = (await session.execute(
        scoped(select(CourseAssignment), CourseAssignment, tenant_id)
        .where(CourseAssignment.course_id == course_id,
               CourseAssignment.user_id == body.user_id)
    )).scalar_one_or_none()
    row = existing or CourseAssignment(user_id=body.user_id, course_id=course_id,
                                       tenant_id=tenant_id)
    if existing is None:
        session.add(row)
        await session.commit()
        await session.refresh(row)
    return CourseAssignmentOut(id=row.id, user_id=user.id, email=user.email)


@router.get("/courses/{course_id}/faculty", response_model=list[CourseAssignmentOut])
async def list_faculty(course_id: int,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> list[CourseAssignmentOut]:
    await require_owned(session, Course, course_id, tenant_id)
    rows = (await session.execute(
        scoped(select(CourseAssignment, User.email), CourseAssignment, tenant_id)
        .join(User, User.id == CourseAssignment.user_id)
        .where(CourseAssignment.course_id == course_id).order_by(CourseAssignment.id)
    )).all()
    return [CourseAssignmentOut(id=a.id, user_id=a.user_id, email=email) for a, email in rows]


@router.delete("/courses/{course_id}/faculty/{user_id}",
               status_code=status.HTTP_204_NO_CONTENT)
async def unassign_faculty(course_id: int, user_id: int,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           _: object = Depends(_managers)) -> Response:
    await require_owned(session, Course, course_id, tenant_id)
    row = (await session.execute(
        scoped(select(CourseAssignment), CourseAssignment, tenant_id)
        .where(CourseAssignment.course_id == course_id,
               CourseAssignment.user_id == user_id)
    )).scalar_one_or_none()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Assignment not found")
    await session.delete(row)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
```

Include `assignments.router` in `main.py`.

- [ ] **Step 5: Run — PASS. Step 6: full suite + mypy + ruff + commit.**
```bash
git add backend/app/schemas/access.py backend/app/routers/assignments.py backend/app/main.py backend/tests/test_assignments_api.py
git commit -m "feat: faculty-course assignment API (assign/list/unassign)"
```

---

### Task 5: Frontend — Users & Access page + faculty assignment

**Files:** Modify `frontend/lib/api.ts`; Create `frontend/app/users/page.tsx`, `frontend/components/UserAdmin.test.tsx`.

**Interfaces:** Consumes the user + assignment endpoints. Produces `api.listUsers/createUser/patchUser/assignFaculty/listFaculty/unassignFaculty`; a Users & Access page.

- [ ] **Step 1: api.ts calls** — add inside `api`:

```ts
  me: () => req("/auth/me"),
  listUsers: () => req("/users"),
  createUser: (b: { email: string; password: string; role: string }) =>
    req("/users", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b) }),
  patchUser: (id: number, b: { is_active?: boolean; password?: string }) =>
    req(`/users/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b) }),
  listFaculty: (courseId: number) => req(`/courses/${courseId}/faculty`),
  assignFaculty: (courseId: number, userId: number) =>
    req(`/courses/${courseId}/faculty`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: userId }) }),
  unassignFaculty: (courseId: number, userId: number) =>
    req(`/courses/${courseId}/faculty/${userId}`, { method: "DELETE" }),
```

(If `me` already exists in api.ts, do not duplicate it.)

- [ ] **Step 2: Failing component test** — `frontend/components/UserAdmin.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserTable, type UserRow } from "@/app/users/page";

const users: UserRow[] = [
  { id: 1, email: "iqac@alpha.edu", role: "iqac", college_id: 1, is_active: true },
  { id: 2, email: "fac@alpha.edu", role: "faculty", college_id: 1, is_active: false },
];

describe("UserTable", () => {
  it("renders users with role and active state and a deactivate/activate action", () => {
    render(<UserTable users={users} onToggle={vi.fn()} onReset={vi.fn()} />);
    expect(screen.getByText("iqac@alpha.edu")).toBeInTheDocument();
    expect(screen.getByText("fac@alpha.edu")).toBeInTheDocument();
    expect(screen.getByText(/inactive/i)).toBeInTheDocument();  // user 2
  });
});
```

- [ ] **Step 3: Run — FAIL.**

- [ ] **Step 4: Page + exported `UserTable`** — `frontend/app/users/page.tsx`. Export a pure `UserTable` component (props `users`, `onToggle(id, next)`, `onReset(id)`) rendering a table with email · role · active-badge · Deactivate/Activate button · Reset-password button; default-export the page (`"use client"`, `use`/effect fetch of `api.listUsers()` + `api.me()`, a create-user form with a role `<select>` whose options are constrained by the caller's role — IQAC → [hod, faculty], HOD → [faculty], loading/error states, cancellation-guard effect matching existing pages). Mirror the structure of an existing client page (e.g. `app/regulations/[id]/cqi/page.tsx`) for the fetch/guard idiom. `UserRow` type = `{id, email, role, college_id, is_active}`.

- [ ] **Step 5: tsc + eslint + vitest — clean. Step 6: commit.**
```bash
git add frontend/lib/api.ts "frontend/app/users/page.tsx" frontend/components/UserAdmin.test.tsx
git commit -m "feat: Users & Access admin page (list/create/deactivate/reset + faculty assign)"
```

---

### Task 6: Frontend — auth guard

**Files:** Create `frontend/components/AuthGuard.tsx`; Modify `frontend/app/layout.tsx` (or a client wrapper) + `frontend/lib/api.ts` (surface 401).

**Interfaces:** Produces `AuthGuard` that redirects to `/login` on an unauthenticated response.

- [ ] **Step 1:** In `frontend/lib/api.ts`, ensure `req()` throws a distinguishable error on 401 (it already throws `Error("401")`; keep it). Create `frontend/components/AuthGuard.tsx` (`"use client"`): a component that wraps children, calls `api.me()` on mount; on rejection with a 401 (`err.message === "401"`) it `router.replace("/login")`; while checking it renders children (or a light placeholder). Use `next/navigation`'s `useRouter`. It must NOT redirect-loop on the `/login` route itself (guard: skip the check when `usePathname()` is `/login`).

```tsx
"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "@/lib/api";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === "/login") return;
    let active = true;
    api.me().catch((e: unknown) => {
      if (active && e instanceof Error && e.message === "401") router.replace("/login");
    });
    return () => { active = false; };
  }, [pathname, router]);
  return <>{children}</>;
}
```

- [ ] **Step 2:** In `frontend/app/layout.tsx`, wrap the app body children in `<AuthGuard>...</AuthGuard>` (layout is a server component; AuthGuard is a client component — importing and using it in the server layout is fine since it's a client boundary). Do not otherwise change the layout.

- [ ] **Step 3: tsc + eslint + vitest — clean.** (No new test required beyond compile; if a Vitest test is trivial to add for the /login skip, add one, else rely on tsc/eslint.)

- [ ] **Step 4: commit.**
```bash
git add frontend/components/AuthGuard.tsx frontend/app/layout.tsx frontend/lib/api.ts
git commit -m "feat: auth guard redirects to /login on 401"
```

---

### Task 7: Seed + docs + finish-line + live smoke

**Files:** Modify `backend/scripts/seed_demo.py`, `PROJECT.md`.

- [ ] **Step 1: Seed** — in `seed_demo.py`, after the demo IQAC/faculty exist, add a demo HOD user (`hod@demo.edu`/`pw`, role HOD) and a `CourseAssignment` assigning the demo faculty user to the demo course. Import `CourseAssignment`. (The demo currently has an IQAC only; add a Faculty user `faculty@demo.edu`/`pw` if none exists, then assign it.) Print the `/users` URL.

- [ ] **Step 2: Verify seed** on a fresh DB (`downgrade base && upgrade head && python -m scripts.seed_demo`), exit 0. Leave seeded.

- [ ] **Step 3: Finish-line** — backend `pytest -q` + `uv run ruff check app tests` + `uv run mypy app` (verify by CATEGORY: only openpyxl/passlib import-untyped/stub notes; NO attr-defined/assignment/call-arg in new code — run `uv run mypy app 2>&1 | grep -E 'error:'` and confirm). Frontend `vitest run` + `tsc --noEmit` + `eslint .`.

- [ ] **Step 4: (Controller) Live smoke** — Super Admin creates a college + IQAC (`POST /colleges/{id}/admin`); that IQAC logs in, creates a Faculty (`POST /users`), assigns them the demo course (`POST /courses/{id}/faculty`), deactivates them (`PATCH`), confirms the deactivated user's login/`/auth/me` → 401.

- [ ] **Step 5: PROJECT.md** — dated bullet for Plan 7 (user & access management; note faculty-write enforcement deferred to Plan 14). Roadmap: `(7) User & Access Management ✅ → (8) UI/UX overhaul ← next`.

- [ ] **Step 6: commit.**
```bash
git add backend/scripts/seed_demo.py PROJECT.md docs/superpowers/plans/2026-07-05-user-access-management.md
git commit -m "docs: mark Plan 7 (User & Access Management) complete"
```

---

## Self-Review

**Spec coverage:** is_active + CHECK + CourseAssignment (T1) ✅; inactive→401 (T2) ✅; bootstrap + role-hierarchy CRUD + forced-tenant + 409 + can't-deactivate-self (T3) ✅; faculty assignment + non-faculty-422 + cross-tenant (T4) ✅; Users page (T5) ✅; auth guard (T6) ✅; seed + deferrals doc (T7) ✅.

**Placeholder scan:** none — full code; inline `__import__` in T2 test annotated with the clean import; `if False`-style dead code avoided.

**Type consistency:** `UserOut`/`UserCreateIn`/`UserPatchIn`/`CollegeAdminIn`, `CourseAssignmentIn`/`Out`, and the `_CAN_CREATE` role matrix are consistent across T3/T4/T5; frontend `UserRow` matches `UserOut`; `User.college_id` (not `scoped`) used consistently for user queries (users aren't TenantMixin).

---

## Execution Handoff

Executing subagent-driven (continuous, per the program directive); controller runs the live smoke in Task 7.
