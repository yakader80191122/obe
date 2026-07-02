# Conventions — OBE Platform

## Layout

Monorepo:
- `backend/` — FastAPI app (`app/`), Alembic migrations, `tests/`. Managed with `uv`.
- `frontend/` — Next.js 15 App Router, TypeScript, Tailwind + shadcn/ui.
- `docs/superpowers/specs/` — design specs. `docs/superpowers/plans/` — implementation plans.

## Backend

- Python 3.12+. SQLAlchemy 2 async (asyncpg). Pydantic v2 for schemas.
- `app/main.py` is a thin aggregator — routers live in `app/routers/`, one per resource.
- **Multi-tenancy is non-negotiable:** every tenant-owned table carries `tenant_id`
  (FK → `colleges.id`). Tenant-scoped routes resolve scope via the `get_tenant_id`
  dependency and filter every query through `app/tenancy.py:scoped(...)`. A route must
  never read `tenant_id` from the request body. Super Admin is the only cross-tenant role.
- Structured JSON logs only (`app/logging.py`). No `print`.
- Tests: pytest + pytest-asyncio + httpx, run against in-memory SQLite; TDD (failing
  test first). Always include a cross-tenant isolation test for new tenant-owned resources.

## Frontend

- App Router, `"use client"` only where interactivity is needed.
- API access goes through `frontend/lib/api.ts` with `credentials: "include"`.
- Tailwind + shadcn/ui components; no other UI kit.

## Naming

- Regulation-year is the versioning anchor (e.g. `RCS2024`). POs/courses/thresholds
  belong to a regulation.
- Files respect DAK soft caps (route module ≤400 lines, `main.py` ≤200). Split by
  responsibility when approached.

## Git

- Feature work on branches (`feat/<slice>`), not `main`. Frequent commits, one per task.
