# Foundation & Org Hierarchy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the OBE platform's running full-stack skeleton (Next.js + FastAPI + Postgres) with password/session auth, strictly-enforced multi-tenant query scoping, and the College→Department→Program→Regulation hierarchy CRUD — with a passing cross-tenant isolation test.

**Architecture:** A monorepo with a Python FastAPI backend (SQLAlchemy 2 async + Postgres 16) and a Next.js/TypeScript frontend. Tenant scope is *injected, not remembered*: a FastAPI dependency resolves `(current_user, tenant_id)` from a signed session cookie, and a scoped-session helper auto-applies `WHERE tenant_id = :tenant` so no route can forget it. Super Admin is the only cross-tenant role. This plan proves the tenancy guarantee with tests before any domain features stack on top.

**Tech Stack:** Python 3.12, FastAPI, SQLAlchemy 2 (async, asyncpg), Alembic, Pydantic v2 / pydantic-settings, passlib[bcrypt], itsdangerous (signed cookies), pytest + pytest-asyncio + httpx; Next.js 15 (App Router) + TypeScript + Tailwind + shadcn/ui; Docker Compose (postgres:16-alpine); uv for Python dependency management.

## Global Constraints

- Python **3.12+**, Node **20+**, Postgres **16+** (Docker image `postgres:16-alpine`), Docker Compose v2 — copied from DAK dependency floor.
- Multi-tenancy: shared DB, shared schema, **`tenant_id` (college id) column on every tenant-owned table**; every tenant-scoped query filters by `tenant_id`. Super Admin is the only cross-tenant role.
- Observability baseline on the backend: **structured JSON logs** (fields `ts`, `level`, `logger`, `msg`, plus any `extra`), and **`/healthz`** (liveness) + **`/readyz`** (readiness) endpoints.
- No billing / no currency in the MVP. Do **not** add the DAK AED default.
- AI: no Anthropic/Claude in the product (not used in this plan; relevant later).
- File-size soft caps (DAK): function 50 lines, route/service module 400, aggregator (`main.py`) 200. Split by responsibility when approached.
- TDD: every behavior gets a failing test first. Frequent commits — one per task minimum.

---

## File Structure

```
obe/
  docker-compose.yml                # postgres:16-alpine + backend service
  .gitignore
  backend/
    pyproject.toml                  # uv-managed deps
    .env.example
    alembic.ini
    app/
      __init__.py
      main.py                       # thin aggregator: app factory + router includes
      config.py                     # pydantic-settings Settings
      logging.py                    # structured JSON logging setup
      db.py                         # async engine, session factory, get_session dep
      security.py                   # password hashing + cookie signing
      auth.py                       # login/logout + current_user dependency
      tenancy.py                    # tenant_id resolution + scoped-session helper
      enums.py                      # Role enum
      models/
        __init__.py
        base.py                     # DeclarativeBase, TimestampMixin, TenantMixin
        user.py                     # User
        org.py                      # College, Department, Program, Regulation
      schemas/
        __init__.py
        auth.py                     # LoginRequest, UserOut
        org.py                      # College/Department/Program/Regulation in/out
      routers/
        __init__.py
        health.py                   # /healthz, /readyz
        auth.py                     # /auth/login, /auth/logout, /auth/me
        colleges.py                 # Super Admin college provisioning
        org.py                      # tenant-scoped Department/Program/Regulation CRUD
    alembic/
      env.py
      versions/                     # generated migrations
    tests/
      conftest.py                   # async test DB, client, user fixtures
      test_health.py
      test_auth.py
      test_colleges.py
      test_org_crud.py
      test_tenant_isolation.py      # THE guarantee: tenant A cannot read tenant B
  frontend/
    package.json
    ...                             # Next.js scaffold (thin shell in this plan)
    app/
      login/page.tsx
      org/page.tsx
    lib/api.ts
```

---

### Task 1: Repo scaffold, Docker Compose, FastAPI skeleton with logging + health

**Files:**
- Create: `.gitignore`, `docker-compose.yml`, `backend/pyproject.toml`, `backend/.env.example`
- Create: `backend/app/__init__.py`, `backend/app/config.py`, `backend/app/logging.py`, `backend/app/main.py`, `backend/app/routers/__init__.py`, `backend/app/routers/health.py`
- Test: `backend/tests/test_health.py`, `backend/tests/conftest.py`

**Interfaces:**
- Consumes: nothing (first task).
- Produces: `app.main:create_app() -> FastAPI` (app factory); `app.config:Settings` with fields `database_url: str`, `session_secret: str`, `super_admin_email: str`, `super_admin_password: str`; `app.config:get_settings() -> Settings`; endpoints `GET /healthz` → `{"status":"ok"}`, `GET /readyz` → `{"status":"ready"}` (503 if DB unreachable).

- [ ] **Step 1: Initialize git and create `.gitignore`**

Run: `git init` (repo is not yet initialized in this folder).

Create `.gitignore`:
```gitignore
# Python
__pycache__/
*.pyc
.venv/
.env
# Node
node_modules/
.next/
# Misc
.DS_Store
```

- [ ] **Step 2: Create `backend/pyproject.toml`**

```toml
[project]
name = "obe-backend"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
    "fastapi>=0.115",
    "uvicorn[standard]>=0.30",
    "sqlalchemy[asyncio]>=2.0.30",
    "asyncpg>=0.29",
    "alembic>=1.13",
    "pydantic>=2.7",
    "pydantic-settings>=2.3",
    "passlib[bcrypt]>=1.7.4",
    "itsdangerous>=2.2",
    "python-multipart>=0.0.9",
]

[dependency-groups]
dev = [
    "pytest>=8.2",
    "pytest-asyncio>=0.23",
    "httpx>=0.27",
    "aiosqlite>=0.20",
]

[tool.pytest.ini_options]
asyncio_mode = "auto"
pythonpath = ["."]
```

Run: `cd backend && uv sync` — expected: creates `.venv` and installs deps.

- [ ] **Step 3: Create `backend/.env.example` and `docker-compose.yml`**

`backend/.env.example`:
```dotenv
DATABASE_URL=postgresql+asyncpg://obe:obe@localhost:5432/obe
SESSION_SECRET=change-me-in-prod
SUPER_ADMIN_EMAIL=admin@obe.local
SUPER_ADMIN_PASSWORD=change-me
```

`docker-compose.yml`:
```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: obe
      POSTGRES_PASSWORD: obe
      POSTGRES_DB: obe
    ports:
      - "5432:5432"
    volumes:
      - obe_pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U obe"]
      interval: 5s
      timeout: 3s
      retries: 5
volumes:
  obe_pgdata:
```

Run: `docker compose up -d db` — expected: `db` container healthy.

- [ ] **Step 4: Create `backend/app/config.py`**

```python
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://obe:obe@localhost:5432/obe"
    session_secret: str = "change-me-in-prod"
    super_admin_email: str = "admin@obe.local"
    super_admin_password: str = "change-me"


@lru_cache
def get_settings() -> Settings:
    return Settings()
```

- [ ] **Step 5: Create `backend/app/logging.py`** (structured JSON logs)

```python
import json
import logging
import sys
from datetime import datetime, timezone


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        if hasattr(record, "extra_fields"):
            payload.update(record.extra_fields)  # type: ignore[attr-defined]
        return json.dumps(payload)


def configure_logging() -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(logging.INFO)
```

- [ ] **Step 6: Write the failing health test**

Create `backend/tests/conftest.py` (minimal for now; expanded in Task 4):
```python
import pytest
from httpx import AsyncClient, ASGITransport

from app.main import create_app


@pytest.fixture
async def client():
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
```

Create `backend/tests/test_health.py`:
```python
async def test_healthz_ok(client):
    resp = await client.get("/healthz")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
```

- [ ] **Step 7: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_health.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app.main'` (or ImportError for `create_app`).

- [ ] **Step 8: Implement health router and app factory**

Create `backend/app/routers/__init__.py` (empty file).

Create `backend/app/routers/health.py`:
```python
from fastapi import APIRouter, Response, status
from sqlalchemy import text

from app.db import engine

router = APIRouter(tags=["health"])


@router.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/readyz")
async def readyz(response: Response) -> dict[str, str]:
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"status": "not ready"}
    return {"status": "ready"}
```

Create `backend/app/main.py`:
```python
from fastapi import FastAPI

from app.logging import configure_logging
from app.routers import health


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(title="OBE Platform API")
    app.include_router(health.router)
    return app


app = create_app()
```

Note: `health.py` imports `app.db.engine` — create the stub in the next step so the import resolves.

- [ ] **Step 9: Create `backend/app/db.py`** (async engine + session)

```python
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import get_settings

engine = create_async_engine(get_settings().database_url, future=True)
SessionFactory = async_sessionmaker(engine, expire_on_commit=False)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with SessionFactory() as session:
        yield session
```

- [ ] **Step 10: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_health.py -v`
Expected: PASS.

- [ ] **Step 11: Commit**

```bash
git add .gitignore docker-compose.yml backend/
git commit -m "feat: scaffold backend with health endpoints and JSON logging"
```

---

### Task 2: Base models, User + Org entities, Alembic migration

**Files:**
- Create: `backend/app/enums.py`, `backend/app/models/__init__.py`, `backend/app/models/base.py`, `backend/app/models/user.py`, `backend/app/models/org.py`
- Create: `backend/alembic.ini`, `backend/alembic/env.py`
- Test: `backend/tests/test_models.py`

**Interfaces:**
- Consumes: `app.db:engine`.
- Produces: `app.models.base:Base` (DeclarativeBase); mixins `TimestampMixin`, `TenantMixin` (adds `tenant_id: Mapped[int]` FK → `colleges.id`); `app.enums:Role` (`SUPER_ADMIN`, `IQAC`, `HOD`, `FACULTY`); models `User(id, email unique, password_hash, role, college_id nullable)`, `College(id, name, code unique)`, `Department(id, tenant_id, name, code)`, `Program(id, tenant_id, department_id, name)`, `Regulation(id, tenant_id, program_id, code, year)`.

- [ ] **Step 1: Create `backend/app/enums.py`**

```python
import enum


class Role(str, enum.Enum):
    SUPER_ADMIN = "super_admin"
    IQAC = "iqac"
    HOD = "hod"
    FACULTY = "faculty"
```

- [ ] **Step 2: Create `backend/app/models/base.py`**

```python
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class TenantMixin:
    tenant_id: Mapped[int] = mapped_column(
        ForeignKey("colleges.id"), nullable=False, index=True
    )
```

- [ ] **Step 3: Create `backend/app/models/user.py` and `backend/app/models/org.py`**

`backend/app/models/user.py`:
```python
from sqlalchemy import Enum as SAEnum
from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.enums import Role
from app.models.base import Base, TimestampMixin


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(SAEnum(Role, name="role"))
    # Null only for SUPER_ADMIN (cross-tenant).
    college_id: Mapped[int | None] = mapped_column(
        ForeignKey("colleges.id"), nullable=True
    )
```

`backend/app/models/org.py`:
```python
from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TenantMixin, TimestampMixin


class College(Base, TimestampMixin):
    __tablename__ = "colleges"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    code: Mapped[str] = mapped_column(String(50), unique=True, index=True)


class Department(Base, TenantMixin, TimestampMixin):
    __tablename__ = "departments"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    code: Mapped[str] = mapped_column(String(50))


class Program(Base, TenantMixin, TimestampMixin):
    __tablename__ = "programs"

    id: Mapped[int] = mapped_column(primary_key=True)
    department_id: Mapped[int] = mapped_column(ForeignKey("departments.id"))
    name: Mapped[str] = mapped_column(String(255))


class Regulation(Base, TenantMixin, TimestampMixin):
    __tablename__ = "regulations"

    id: Mapped[int] = mapped_column(primary_key=True)
    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id"))
    code: Mapped[str] = mapped_column(String(50))
    year: Mapped[int] = mapped_column()
```

`backend/app/models/__init__.py` (import all so Alembic autogenerate sees them):
```python
from app.models.base import Base
from app.models.org import College, Department, Program, Regulation
from app.models.user import User

__all__ = ["Base", "College", "Department", "Program", "Regulation", "User"]
```

- [ ] **Step 4: Write the failing model test**

Create `backend/tests/test_models.py`:
```python
from app.enums import Role
from app.models import College, Department, Program, Regulation, User


def test_tenant_models_have_tenant_id():
    for model in (Department, Program, Regulation):
        assert "tenant_id" in model.__table__.columns

def test_college_is_not_tenant_scoped():
    assert "tenant_id" not in College.__table__.columns

def test_user_role_enum():
    assert Role.SUPER_ADMIN.value == "super_admin"
    assert "college_id" in User.__table__.columns
```

- [ ] **Step 5: Run test to verify it fails, then passes**

Run: `cd backend && uv run pytest tests/test_models.py -v`
Expected: FAIL first if models not yet importable; after Steps 1-3 are in place, PASS. (If it passes immediately because the model files already exist, that's fine — the test still guards the tenant_id invariant.)

- [ ] **Step 6: Configure Alembic**

Run: `cd backend && uv run alembic init alembic` (creates `alembic/` + `alembic.ini`).

Edit `backend/alembic/env.py` — replace the body so it uses our metadata and a synchronous URL for migrations. Key changes:
```python
import asyncio
from logging.config import fileConfig

from sqlalchemy import pool
from sqlalchemy.ext.asyncio import async_engine_from_config

from alembic import context
from app.config import get_settings
from app.models import Base

config = context.config
config.set_main_option("sqlalchemy.url", get_settings().database_url)
if config.config_file_name is not None:
    fileConfig(config.config_file_name)
target_metadata = Base.metadata


def do_run_migrations(connection):
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations():
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online():
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    raise RuntimeError("Offline mode not supported")
else:
    run_migrations_online()
```

- [ ] **Step 7: Generate and apply the initial migration**

Run:
```bash
cd backend
uv run alembic revision --autogenerate -m "initial schema"
uv run alembic upgrade head
```
Expected: a migration file appears in `alembic/versions/`; `upgrade` creates tables `colleges`, `users`, `departments`, `programs`, `regulations` in Postgres.

- [ ] **Step 8: Commit**

```bash
git add backend/app/models backend/app/enums.py backend/alembic backend/alembic.ini backend/tests/test_models.py
git commit -m "feat: add org + user models and initial migration"
```

---

### Task 3: Password hashing, session cookies, login/logout, current_user

**Files:**
- Create: `backend/app/security.py`, `backend/app/auth.py`, `backend/app/schemas/__init__.py`, `backend/app/schemas/auth.py`, `backend/app/routers/auth.py`
- Modify: `backend/app/main.py` (include auth router + startup super-admin seed)
- Test: `backend/tests/test_auth.py`, `backend/tests/conftest.py` (expand)

**Interfaces:**
- Consumes: `app.models.User`, `app.enums.Role`, `app.config.get_settings`, `app.db.get_session`.
- Produces: `app.security:hash_password(str) -> str`, `verify_password(str, str) -> bool`, `sign_session(user_id: int) -> str`, `read_session(token: str) -> int | None`; `app.auth:get_current_user(...) -> User` (401 if no/invalid cookie); constant `SESSION_COOKIE = "obe_session"`; endpoints `POST /auth/login` (body `LoginRequest{email,password}`, sets cookie, returns `UserOut`), `POST /auth/logout`, `GET /auth/me` → `UserOut`.

- [ ] **Step 1: Create `backend/app/security.py`**

```python
from itsdangerous import BadSignature, URLSafeSerializer
from passlib.context import CryptContext

from app.config import get_settings

_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
_serializer = URLSafeSerializer(get_settings().session_secret, salt="session")


def hash_password(raw: str) -> str:
    return _pwd.hash(raw)


def verify_password(raw: str, hashed: str) -> bool:
    return _pwd.verify(raw, hashed)


def sign_session(user_id: int) -> str:
    return _serializer.dumps({"uid": user_id})


def read_session(token: str) -> int | None:
    try:
        data = _serializer.loads(token)
        return int(data["uid"])
    except (BadSignature, KeyError, ValueError, TypeError):
        return None
```

- [ ] **Step 2: Create `backend/app/schemas/auth.py`**

`backend/app/schemas/__init__.py` (empty). `backend/app/schemas/auth.py`:
```python
from pydantic import BaseModel, ConfigDict, EmailStr

from app.enums import Role


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    role: Role
    college_id: int | None
```

Note: `EmailStr` requires the `email-validator` package — add `"pydantic[email]>=2.7"` to `pyproject.toml` dependencies and re-run `uv sync`.

- [ ] **Step 3: Create `backend/app/auth.py` (current_user dependency)**

```python
from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import User
from app.security import read_session

SESSION_COOKIE = "obe_session"


async def get_current_user(
    obe_session: str | None = Cookie(default=None),
    session: AsyncSession = Depends(get_session),
) -> User:
    uid = read_session(obe_session) if obe_session else None
    if uid is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    user = await session.get(User, uid)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return user
```

Note: the `Cookie` parameter name `obe_session` must match `SESSION_COOKIE`.

- [ ] **Step 4: Write the failing auth test**

Expand `backend/tests/conftest.py` to provide an isolated async DB (SQLite in-memory shared) and a session-override + user-seeding fixture:
```python
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.db import get_session
from app.enums import Role
from app.main import create_app
from app.models import Base, College, User
from app.security import hash_password

TEST_URL = "sqlite+aiosqlite:///file::memory:?cache=shared&uri=true"


@pytest_asyncio.fixture
async def db_engine():
    engine = create_async_engine(TEST_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    await engine.dispose()


@pytest_asyncio.fixture
async def session_factory(db_engine):
    return async_sessionmaker(db_engine, expire_on_commit=False)


@pytest_asyncio.fixture
async def client(session_factory):
    app = create_app()

    async def _override():
        async with session_factory() as s:
            yield s

    app.dependency_overrides[get_session] = _override
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


@pytest_asyncio.fixture
async def seed(session_factory):
    """Create two colleges and one user per role; returns handy ids."""
    async with session_factory() as s:
        c1 = College(name="Alpha College", code="ALPHA")
        c2 = College(name="Beta College", code="BETA")
        s.add_all([c1, c2])
        await s.flush()
        admin = User(email="admin@obe.local", password_hash=hash_password("pw"),
                     role=Role.SUPER_ADMIN, college_id=None)
        iqac1 = User(email="iqac@alpha.edu", password_hash=hash_password("pw"),
                     role=Role.IQAC, college_id=c1.id)
        iqac2 = User(email="iqac@beta.edu", password_hash=hash_password("pw"),
                     role=Role.IQAC, college_id=c2.id)
        s.add_all([admin, iqac1, iqac2])
        await s.commit()
        return {"c1": c1.id, "c2": c2.id,
                "admin": "admin@obe.local", "iqac1": "iqac@alpha.edu",
                "iqac2": "iqac@beta.edu", "pw": "pw"}


async def login(client, email, password="pw"):
    resp = await client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp
```

Create `backend/tests/test_auth.py`:
```python
async def test_login_sets_cookie_and_me_returns_user(client, seed):
    resp = await client.post("/auth/login",
                             json={"email": seed["iqac1"], "password": "pw"})
    assert resp.status_code == 200
    assert resp.json()["role"] == "iqac"
    me = await client.get("/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == seed["iqac1"]

async def test_login_bad_password_401(client, seed):
    resp = await client.post("/auth/login",
                             json={"email": seed["iqac1"], "password": "wrong"})
    assert resp.status_code == 401

async def test_me_without_cookie_401(client, seed):
    resp = await client.get("/auth/me")
    assert resp.status_code == 401
```

- [ ] **Step 5: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_auth.py -v`
Expected: FAIL — 404 on `/auth/login` (router not yet added).

- [ ] **Step 6: Implement `backend/app/routers/auth.py`**

```python
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import SESSION_COOKIE, get_current_user
from app.db import get_session
from app.models import User
from app.schemas.auth import LoginRequest, UserOut
from app.security import sign_session, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=UserOut)
async def login(
    body: LoginRequest,
    response: Response,
    session: AsyncSession = Depends(get_session),
) -> User:
    result = await session.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")
    response.set_cookie(
        SESSION_COOKIE, sign_session(user.id), httponly=True, samesite="lax"
    )
    return user


@router.post("/logout")
async def logout(response: Response) -> dict[str, str]:
    response.delete_cookie(SESSION_COOKIE)
    return {"status": "logged out"}


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)) -> User:
    return user
```

- [ ] **Step 7: Wire the router and a startup super-admin seed in `main.py`**

Modify `backend/app/main.py`:
```python
from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy import select

from app.config import get_settings
from app.db import SessionFactory
from app.enums import Role
from app.logging import configure_logging
from app.models import User
from app.routers import auth, health
from app.security import hash_password


async def seed_super_admin() -> None:
    s = get_settings()
    async with SessionFactory() as session:
        exists = await session.execute(select(User).where(User.email == s.super_admin_email))
        if exists.scalar_one_or_none() is None:
            session.add(User(email=s.super_admin_email,
                             password_hash=hash_password(s.super_admin_password),
                             role=Role.SUPER_ADMIN, college_id=None))
            await session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await seed_super_admin()
    yield


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(title="OBE Platform API", lifespan=lifespan)
    app.include_router(health.router)
    app.include_router(auth.router)
    return app


app = create_app()
```

Note: tests override `get_session` but the lifespan seed uses the real `SessionFactory`; in tests the `seed` fixture creates the admin, and the lifespan seed against a non-running DB would error. Guard by wrapping `seed_super_admin()` in a `try/except` that logs and continues, OR disable lifespan in tests by constructing the app without it. Simplest: wrap the seed body in `try/except Exception` and log — production still seeds, tests are unaffected.

- [ ] **Step 8: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_auth.py -v`
Expected: PASS (3 tests).

- [ ] **Step 9: Commit**

```bash
git add backend/app/security.py backend/app/auth.py backend/app/schemas backend/app/routers/auth.py backend/app/main.py backend/tests/conftest.py backend/tests/test_auth.py backend/pyproject.toml
git commit -m "feat: password/session auth with login, logout, and current_user"
```

---

### Task 4: Tenant scoping + role dependency (the guarantee)

**Files:**
- Create: `backend/app/tenancy.py`
- Test: `backend/tests/test_tenant_isolation.py`

**Interfaces:**
- Consumes: `app.auth.get_current_user`, `app.enums.Role`, `app.models.User`.
- Produces:
  - `app.tenancy:get_tenant_id(user: User = Depends(get_current_user)) -> int` — returns `user.college_id`; raises 403 if the user is Super Admin (Super Admin must use the cross-tenant `/colleges` API, not tenant-scoped routes).
  - `app.tenancy:require_roles(*roles: Role)` — returns a dependency that raises 403 unless `current_user.role` is in `roles`.
  - `app.tenancy:scoped(stmt, tenant_id)` — helper applying `.where(Model.tenant_id == tenant_id)`; used by all tenant CRUD so a route cannot forget the filter.

- [ ] **Step 1: Write the failing isolation test**

Create `backend/tests/test_tenant_isolation.py`:
```python
from app.tenancy import get_tenant_id, require_roles  # import guard

async def test_super_admin_blocked_from_tenant_scope(client, seed):
    await client.post("/auth/login", json={"email": seed["admin"], "password": "pw"})
    # /org/departments is a tenant-scoped route (Task 6). Super admin must be 403 here.
    resp = await client.get("/org/departments")
    assert resp.status_code == 403

async def test_iqac_gets_own_college_scope(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    resp = await client.get("/org/departments")
    assert resp.status_code == 200  # empty list, but scoped to c1
```

Note: these routes are implemented in Task 6; this test will fully pass after Task 6. For Task 4, add a focused unit test that does not depend on routes:
```python
import pytest
from fastapi import HTTPException

from app.enums import Role
from app.models import User
from app.tenancy import get_tenant_id


def test_get_tenant_id_returns_college_id():
    user = User(id=1, email="a@b.c", password_hash="x", role=Role.IQAC, college_id=7)
    assert get_tenant_id(user) == 7


def test_get_tenant_id_blocks_super_admin():
    admin = User(id=1, email="a@b.c", password_hash="x",
                 role=Role.SUPER_ADMIN, college_id=None)
    with pytest.raises(HTTPException) as exc:
        get_tenant_id(admin)
    assert exc.value.status_code == 403
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_tenant_isolation.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app.tenancy'`.

- [ ] **Step 3: Implement `backend/app/tenancy.py`**

```python
from collections.abc import Callable

from fastapi import Depends, HTTPException, status

from app.auth import get_current_user
from app.enums import Role
from app.models import User


def get_tenant_id(user: User = Depends(get_current_user)) -> int:
    if user.role == Role.SUPER_ADMIN or user.college_id is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Super Admin has no tenant scope; use the /colleges API",
        )
    return user.college_id


def require_roles(*roles: Role) -> Callable[[User], User]:
    async def _dep(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role")
        return user

    return _dep


def scoped(stmt, model, tenant_id: int):
    """Apply the mandatory tenant filter to a select() statement."""
    return stmt.where(model.tenant_id == tenant_id)
```

Note: `get_tenant_id` is called directly (not awaited) in the unit test — keep it a plain `def` so FastAPI resolves the `Depends` at request time and the unit test can call it with a `User` instance.

- [ ] **Step 4: Run the unit test to verify it passes**

Run: `cd backend && uv run pytest tests/test_tenant_isolation.py::test_get_tenant_id_returns_college_id tests/test_tenant_isolation.py::test_get_tenant_id_blocks_super_admin -v`
Expected: PASS. (The route-level tests stay red until Task 6 — that's expected; note it and continue.)

- [ ] **Step 5: Commit**

```bash
git add backend/app/tenancy.py backend/tests/test_tenant_isolation.py
git commit -m "feat: tenant scoping and role dependencies"
```

---

### Task 5: Super Admin college provisioning

**Files:**
- Create: `backend/app/schemas/org.py`, `backend/app/routers/colleges.py`
- Modify: `backend/app/main.py` (include colleges router)
- Test: `backend/tests/test_colleges.py`

**Interfaces:**
- Consumes: `app.tenancy.require_roles`, `app.enums.Role.SUPER_ADMIN`, `app.db.get_session`, `app.models.College`.
- Produces: schemas `CollegeIn{name, code}`, `CollegeOut{id, name, code}`; endpoints (all Super-Admin-only) `POST /colleges`, `GET /colleges`.

- [ ] **Step 1: Create `backend/app/schemas/org.py`**

```python
from pydantic import BaseModel, ConfigDict


class CollegeIn(BaseModel):
    name: str
    code: str


class CollegeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str


class DepartmentIn(BaseModel):
    name: str
    code: str


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str


class ProgramIn(BaseModel):
    department_id: int
    name: str


class ProgramOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    department_id: int
    name: str


class RegulationIn(BaseModel):
    program_id: int
    code: str
    year: int


class RegulationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    program_id: int
    code: str
    year: int
```

- [ ] **Step 2: Write the failing colleges test**

Create `backend/tests/test_colleges.py`:
```python
async def test_super_admin_can_create_and_list_colleges(client, seed):
    await client.post("/auth/login", json={"email": seed["admin"], "password": "pw"})
    resp = await client.post("/colleges", json={"name": "Gamma", "code": "GAMMA"})
    assert resp.status_code == 201, resp.text
    assert resp.json()["code"] == "GAMMA"
    listing = await client.get("/colleges")
    codes = {c["code"] for c in listing.json()}
    assert {"ALPHA", "BETA", "GAMMA"} <= codes

async def test_non_super_admin_cannot_create_college(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    resp = await client.post("/colleges", json={"name": "X", "code": "X"})
    assert resp.status_code == 403
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_colleges.py -v`
Expected: FAIL — 404 (router not added).

- [ ] **Step 4: Implement `backend/app/routers/colleges.py`**

```python
from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import College
from app.schemas.org import CollegeIn, CollegeOut
from app.tenancy import require_roles

router = APIRouter(prefix="/colleges", tags=["colleges"])


@router.post("", response_model=CollegeOut, status_code=status.HTTP_201_CREATED)
async def create_college(
    body: CollegeIn,
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> College:
    college = College(name=body.name, code=body.code)
    session.add(college)
    await session.commit()
    await session.refresh(college)
    return college


@router.get("", response_model=list[CollegeOut])
async def list_colleges(
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.SUPER_ADMIN)),
) -> list[College]:
    result = await session.execute(select(College).order_by(College.id))
    return list(result.scalars().all())
```

Modify `backend/app/main.py` to `from app.routers import auth, colleges, health` and add `app.include_router(colleges.router)`.

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_colleges.py -v`
Expected: PASS (2 tests).

- [ ] **Step 6: Commit**

```bash
git add backend/app/schemas/org.py backend/app/routers/colleges.py backend/app/main.py backend/tests/test_colleges.py
git commit -m "feat: super-admin college provisioning"
```

---

### Task 6: Tenant-scoped Department/Program/Regulation CRUD + isolation proof

**Files:**
- Create: `backend/app/routers/org.py`
- Modify: `backend/app/main.py` (include org router)
- Test: `backend/tests/test_org_crud.py`; complete `backend/tests/test_tenant_isolation.py`

**Interfaces:**
- Consumes: `app.tenancy.get_tenant_id`, `app.tenancy.require_roles`, `app.tenancy.scoped`, `app.db.get_session`, org models, org schemas.
- Produces: endpoints (IQAC + HOD roles; all tenant-scoped via `get_tenant_id`):
  - `POST /org/departments`, `GET /org/departments`
  - `POST /org/programs`, `GET /org/programs`
  - `POST /org/regulations`, `GET /org/regulations`
  Every row is created with `tenant_id = get_tenant_id(...)` and every list is filtered through `scoped(...)`.

- [ ] **Step 1: Write the failing CRUD + isolation tests**

Create `backend/tests/test_org_crud.py`:
```python
async def test_department_create_is_tenant_scoped(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    resp = await client.post("/org/departments", json={"name": "CS", "code": "CS"})
    assert resp.status_code == 201, resp.text
    listing = await client.get("/org/departments")
    assert [d["code"] for d in listing.json()] == ["CS"]

async def test_program_and_regulation_flow(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    dep = (await client.post("/org/departments", json={"name": "CS", "code": "CS"})).json()
    prog = (await client.post("/org/programs",
            json={"department_id": dep["id"], "name": "B.Sc CS"})).json()
    reg = await client.post("/org/regulations",
            json={"program_id": prog["id"], "code": "RCS2024", "year": 2024})
    assert reg.status_code == 201
    assert reg.json()["year"] == 2024
```

Complete `backend/tests/test_tenant_isolation.py` by adding the cross-tenant test:
```python
async def test_college_a_cannot_see_college_b_departments(client, seed):
    # iqac1 (college A) creates a department
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    await client.post("/org/departments", json={"name": "A-Dept", "code": "AD"})
    # iqac2 (college B) logs in and must NOT see it
    await client.post("/auth/login", json={"email": seed["iqac2"], "password": "pw"})
    listing = await client.get("/org/departments")
    assert listing.status_code == 200
    assert all(d["code"] != "AD" for d in listing.json())
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && uv run pytest tests/test_org_crud.py tests/test_tenant_isolation.py -v`
Expected: FAIL — 404 on `/org/*` routes.

- [ ] **Step 3: Implement `backend/app/routers/org.py`**

```python
from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Department, Program, Regulation
from app.schemas.org import (
    DepartmentIn, DepartmentOut,
    ProgramIn, ProgramOut,
    RegulationIn, RegulationOut,
)
from app.tenancy import get_tenant_id, require_roles, scoped

router = APIRouter(prefix="/org", tags=["org"])
_staff = require_roles(Role.IQAC, Role.HOD)


@router.post("/departments", response_model=DepartmentOut,
             status_code=status.HTTP_201_CREATED)
async def create_department(
    body: DepartmentIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Department:
    dept = Department(name=body.name, code=body.code, tenant_id=tenant_id)
    session.add(dept)
    await session.commit()
    await session.refresh(dept)
    return dept


@router.get("/departments", response_model=list[DepartmentOut])
async def list_departments(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[Department]:
    stmt = scoped(select(Department), Department, tenant_id).order_by(Department.id)
    result = await session.execute(stmt)
    return list(result.scalars().all())


@router.post("/programs", response_model=ProgramOut,
             status_code=status.HTTP_201_CREATED)
async def create_program(
    body: ProgramIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Program:
    prog = Program(name=body.name, department_id=body.department_id, tenant_id=tenant_id)
    session.add(prog)
    await session.commit()
    await session.refresh(prog)
    return prog


@router.get("/programs", response_model=list[ProgramOut])
async def list_programs(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[Program]:
    stmt = scoped(select(Program), Program, tenant_id).order_by(Program.id)
    result = await session.execute(stmt)
    return list(result.scalars().all())


@router.post("/regulations", response_model=RegulationOut,
             status_code=status.HTTP_201_CREATED)
async def create_regulation(
    body: RegulationIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Regulation:
    reg = Regulation(program_id=body.program_id, code=body.code, year=body.year,
                     tenant_id=tenant_id)
    session.add(reg)
    await session.commit()
    await session.refresh(reg)
    return reg


@router.get("/regulations", response_model=list[RegulationOut])
async def list_regulations(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[Regulation]:
    stmt = scoped(select(Regulation), Regulation, tenant_id).order_by(Regulation.id)
    result = await session.execute(stmt)
    return list(result.scalars().all())
```

Note: this file is ~90 lines with 6 focused endpoints — under the 400-line route cap. If it grows in later plans, split by aggregate.

Modify `backend/app/main.py` to `from app.routers import auth, colleges, health, org` and add `app.include_router(org.router)`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && uv run pytest tests/test_org_crud.py tests/test_tenant_isolation.py -v`
Expected: PASS — including `test_college_a_cannot_see_college_b_departments` and the two route-level tests deferred from Task 4 (`test_super_admin_blocked_from_tenant_scope`, `test_iqac_gets_own_college_scope`).

- [ ] **Step 5: Run the full backend suite**

Run: `cd backend && uv run pytest -v`
Expected: ALL PASS (health, models, auth, colleges, org_crud, tenant_isolation).

- [ ] **Step 6: Commit**

```bash
git add backend/app/routers/org.py backend/app/main.py backend/tests/test_org_crud.py backend/tests/test_tenant_isolation.py
git commit -m "feat: tenant-scoped org hierarchy CRUD with isolation tests"
```

---

### Task 7: Frontend shell — Next.js login + org list

**Files:**
- Create: `frontend/` (Next.js scaffold), `frontend/lib/api.ts`, `frontend/app/login/page.tsx`, `frontend/app/org/page.tsx`
- Modify: `backend/app/main.py` (add CORS for the frontend origin)
- Test: `frontend/app/login/login.test.tsx` (Vitest + Testing Library)

**Interfaces:**
- Consumes: backend endpoints `POST /auth/login`, `GET /auth/me`, `GET /org/departments`.
- Produces: a `/login` page that authenticates and an `/org` page that lists the logged-in tenant's departments. `frontend/lib/api.ts` exports `api.login(email, password)`, `api.me()`, `api.listDepartments()` (all `fetch` with `credentials: "include"`).

- [ ] **Step 1: Scaffold Next.js + Tailwind + shadcn + Vitest**

Run:
```bash
npx create-next-app@latest frontend --typescript --tailwind --app --eslint --no-src-dir --import-alias "@/*"
cd frontend
npx shadcn@latest init -d
npx shadcn@latest add button input card
npm i -D vitest @testing-library/react @testing-library/jest-dom jsdom @vitejs/plugin-react
```

Add to `frontend/package.json` scripts: `"test": "vitest run"`. Create `frontend/vitest.config.ts` with the React plugin and `environment: "jsdom"`, `globals: true`, and a setup file importing `@testing-library/jest-dom`.

- [ ] **Step 2: Add CORS to the backend**

Modify `backend/app/main.py` — inside `create_app`, after creating `app`:
```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

- [ ] **Step 3: Create `frontend/lib/api.ts`**

```typescript
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function req(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, { credentials: "include", ...init });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.status === 204 ? null : res.json();
}

export const api = {
  login: (email: string, password: string) =>
    req("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  me: () => req("/auth/me"),
  listDepartments: () => req("/org/departments"),
};
```

- [ ] **Step 4: Write the failing login-page test**

Create `frontend/app/login/login.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import LoginPage from "./page";

describe("LoginPage", () => {
  it("renders email and password fields and a submit button", () => {
    render(<LoginPage />);
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `cd frontend && npm test`
Expected: FAIL — cannot find `./page` (LoginPage not created).

- [ ] **Step 6: Implement the login and org pages**

Create `frontend/app/login/page.tsx`:
```tsx
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.login(email, password);
      router.push("/org");
    } catch {
      setError("Invalid credentials");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto mt-24 flex max-w-sm flex-col gap-4">
      <h1 className="text-xl font-semibold">Sign in</h1>
      <label htmlFor="email">Email</label>
      <input id="email" className="border p-2" value={email}
             onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="password">Password</label>
      <input id="password" type="password" className="border p-2" value={password}
             onChange={(e) => setPassword(e.target.value)} />
      {error && <p className="text-red-600">{error}</p>}
      <button type="submit" className="bg-black p-2 text-white">Sign in</button>
    </form>
  );
}
```

Create `frontend/app/org/page.tsx`:
```tsx
"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Dept = { id: number; name: string; code: string };

export default function OrgPage() {
  const [depts, setDepts] = useState<Dept[]>([]);
  useEffect(() => { api.listDepartments().then(setDepts).catch(() => {}); }, []);
  return (
    <main className="mx-auto mt-12 max-w-2xl">
      <h1 className="text-xl font-semibold">Departments</h1>
      <ul className="mt-4 divide-y">
        {depts.map((d) => (
          <li key={d.id} className="py-2">{d.code} — {d.name}</li>
        ))}
      </ul>
    </main>
  );
}
```

- [ ] **Step 7: Run test to verify it passes**

Run: `cd frontend && npm test`
Expected: PASS.

- [ ] **Step 8: Manual golden-path check (DAK finish-line)**

Run (three terminals): `docker compose up -d db`; `cd backend && uv run alembic upgrade head && uv run uvicorn app.main:app --reload`; `cd frontend && npm run dev`.
Then: open `http://localhost:3000/login`, sign in as the seeded IQAC user (create one via a quick script or `POST /colleges` as super admin then insert an IQAC user), confirm redirect to `/org` and an empty (or populated) department list. Verify the backend logs are single-line JSON.

- [ ] **Step 9: Commit**

```bash
git add frontend/ backend/app/main.py
git commit -m "feat: next.js login and org list shell"
```

---

## Self-Review

**1. Spec coverage (against `2026-07-02-obe-platform-mvp-design.md`):**
- §3 stack (Next.js + FastAPI + Postgres + Tailwind/shadcn, uv, Docker) → Tasks 1, 7. ✅
- §4 domain model — College/Department/Program/Regulation + Regulation anchor → Task 2 (models), Task 6 (CRUD). ✅ (PEO/PO/PSO, Course, CO, assessments, attainment, CQI are **out of scope for Plan 1** — they belong to Plans 2–5, per the roadmap.)
- §7.1 multi-tenancy injected-not-remembered + `tenant_id` per row + Super Admin cross-tenant → Task 4 + Task 6 (isolation test). ✅
- §7.5 DAK baselines: JSON logs + `/healthz` + `/readyz` → Task 1. ✅ (Sentry-wrapped-but-disabled is deferred to a later infra task — noted, not silently dropped.)
- §9 testing: engine tests belong to Plan 4; **cross-tenant isolation test** is delivered here (Task 6). ✅
- Auth primitive (roles Super Admin/IQAC/HOD/Faculty) → Tasks 2–4. ✅

**2. Placeholder scan:** No "TBD/handle edge cases/similar to Task N". Every code step shows complete code. One explicit deferral is *named* (Sentry hook), not left vague.

**3. Type consistency:** `get_tenant_id`, `require_roles`, `scoped`, `SESSION_COOKIE`, `get_current_user`, `hash_password`/`verify_password`/`sign_session`/`read_session`, and the `*In`/`*Out` schema names are used identically across Tasks 3–7. The `obe_session` cookie name matches `SESSION_COOKIE = "obe_session"`.

**Known deferrals (carried to later plans, not gaps):** Sentry hook wiring; frontend auth-guard/redirect middleware; role-based nav; the DAK auto-updating pages (`/vibe-code`, `/journey`, etc.); PROJECT.md/CONVENTIONS.md scaffolding (recommend adding in a pre-Task-1 chore or via `dak init` adaptation).
