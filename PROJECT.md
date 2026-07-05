---
goal: Multi-tenant SaaS for Outcome-Based Education (OBE) at UGC-autonomous arts & science colleges in India
domain: Education / accreditation (NAAC)
audience: College IQAC coordinators, HODs, and faculty
status: building
---

# OBE Platform

A multi-tenant SaaS implementing the **direct-attainment loop** for autonomous
arts & science colleges, topped with one AI agent (Gap-analysis / CQI loop).

## Current State

- **2026-07-05** — Plan 4 (Attainment Engine) complete on branch
  `feat/attainment-engine`. Pure, zero-I/O engine (`app/engine/attainment.py`):
  `co_attainment` (band + average methods, internal/external blend) and
  `po_rollup` (weighted CO→PO/PSO rollup), driven by a per-regulation
  `AttainmentConfig` (target%, level bands, method, internal/external and
  direct/indirect weights) with a get-with-defaults/put-upsert config API
  (IQAC-write, IQAC/HOD/Faculty-read). A compute service maps `Question` +
  `Assessment.kind` + `Mark` + `COPOMap`/`COPSOMap` rows into engine inputs
  behind `GET /courses/{id}/attainment` and `GET /regulations/{id}/attainment/po`,
  plus a frontend CO-attainment dashboard and PO/PSO rollup page. **MVP
  decisions:** cohort rule — a CO's evaluated cohort is students with **≥1
  mark on any question tagged to that CO**; a student missing a mark on one
  of that CO-group's questions scores **0** for it (enrolled-but-never-marked
  students are excluded) — keeps the engine pure/deterministic without
  coupling to enrollment; attainment blend is **100% direct** in MVP (the
  config carries an `indirect_weight` knob, but it is unused/carried-only).
  Persisting `COAttainment`/`POAttainment` snapshot tables is deliberately
  deferred to Plan 5, where the CQI loop's cross-cycle comparison first needs
  history — Plan 4 computes on-demand and returns the exact shape a snapshot
  would store. Extended `scripts/seed_demo.py` with a second student, an
  END_SEM assessment with two Bloom-tagged questions, more marks across both
  internal and end-sem questions for both students, and a seeded
  `AttainmentConfig` row — verified clean against a fresh DB
  (`alembic downgrade base && upgrade head && seed_demo`) and printing the new
  `/courses/{id}/attainment` + `/regulations/{id}/attainment` URLs. 108 backend
  tests + 4 frontend test files green. Not yet merged to `main`.
  **Next: Plan 5 — CQI Agent.**

- **2026-07-04** — Plan 3 (Assessment & Marks Import) complete on branch
  `feat/assessment-and-marks-import`. `Student` / `Enrollment` / `Assessment` /
  `Question` / `Mark` models (tenant-scoped, regulation/course/CO-consistency
  guarded) + CRUD routers, bulk marks upsert endpoint + `MarkGridOut` grid
  read, an Excel template-generation/import round-trip (`app.imports.excel`)
  for offline mark entry, and a marks-grid frontend page wired to it. Extended
  `scripts/seed_demo.py` with a demo student, enrollment, a CT1 internal-test
  assessment with two Bloom-tagged questions, and one seeded mark — verified
  clean against a fresh DB (`alembic downgrade base && upgrade head && seed_demo`)
  and printing the new `/assessments/{id}/marks` URL. ~79 backend tests + 3
  frontend tests green. Not yet merged to `main`.
  **Next: Plan 4 — Attainment Engine.**

- **2026-07-04** — Plan 2 (Outcomes & Mapping) complete on branch
  `feat/outcomes-and-mapping`. Backend (Tasks 1–6, committed earlier): PEO/PO/PSO
  CRUD, PO↔PEO articulation map, Course + CO CRUD (Bloom-tagged, Faculty-writable),
  and weighted CO↔PO / CO↔PSO matrix routers — all tenant-scoped and
  regulation-consistent. Frontend (Task 7): a generalized `CorrelationMatrix`
  renders **both** CO-PO and CO-PSO matrices on the course page, auto-loading
  POs/PSOs from the course's regulation via a new `GET /courses/{id}` endpoint
  (closes the deferred detail-endpoint item). Added `scripts/seed_demo.py` for a
  one-command local demo tenant (login `iqac@demo.edu`/`pw`). All green: 53 backend
  tests, 2 frontend tests, tsc + eslint clean; golden path exercised end-to-end
  (login → outcomes → populated CO-PO & CO-PSO matrices). Fixed a local `.env`
  bug where `SUPER_ADMIN_EMAIL` used a reserved `.local` TLD that `EmailStr`
  rejects at login (now `admin@obe.io`). Not yet merged to `main`.
  **Next: Plan 3 — Assessment & Marks Import.**

- **2026-07-02** — Plan 1 (Foundation & Org Hierarchy) implemented subagent-driven,
  all 7 tasks reviewed and passing (~20 backend tests + 1 frontend test green).
  Running full-stack: FastAPI + Postgres backend (auth, strict multi-tenant scoping,
  College→Department→Program→Regulation CRUD, health/observability) + Next.js login/org
  shell. Cross-tenant isolation proven (incl. nested-create IDOR fix). Final whole-branch
  review verdict: merge with fixes — security-hardening fixes applied (boot guard vs.
  default secrets, timed sessions, secure cookie, `/readyz` logging, enum-drop downgrade).
  On branch `feat/foundation-org-hierarchy`; not yet merged to `main`.

## Security-hardening backlog (Plan 2 security pass)

Deferred from Plan 1 final review — track before production:
- Login timing side-channel / user enumeration (verify against dummy hash for unknown email).
- Per-tenant uniqueness on `department.code` / `regulation.code`.
- CHECK constraint enforcing `college_id NOT NULL` for non-Super-Admin users (when user CRUD lands).
- Frontend: auth guard + 401→/login redirect on `/org` (replace silent catch); remove unused shadcn components; product metadata/title/favicon.
- CSRF strategy when frontend/backend move to different domains (SameSite=None; Secure + CSRF tokens).
- Confirm whether Faculty should have read-only `/org` access (currently IQAC/HOD only).

## Plan 2 UI follow-ups (thin-by-design; wire when needed)

The outcomes editor is deliberately minimal. Backends exist and are tested, but
these have **no UI yet** — reaching a matrix from a blank DB currently needs the
seed script or API:
- Create-course form on the outcomes page (only PO-add exists today).
- PSO and PEO create forms (mirror the PO form) + PO↔PEO map editor.
- Staff-user creation (IQAC/HOD/Faculty) — no API/UI at all; Super Admin can only
  create colleges, so new tenants are bootstrapped via `seed_demo.py` / direct DB.
  Tracked against the "college_id CHECK when user CRUD lands" backlog item.
- Frontend auth guard + 401→/login redirect (still the Plan 1 backlog item).

## Design & Plans

- Spec: `docs/superpowers/specs/2026-07-02-obe-platform-mvp-design.md`
- Plan 1 (this slice): `docs/superpowers/plans/2026-07-02-foundation-and-org-hierarchy.md`
- Plan roadmap: (1) Foundation & Org Hierarchy ✅ → (2) Outcomes & Mapping ✅ →
  (3) Assessment & Marks Import ✅ → (4) Attainment Engine ✅ →
  **(5) CQI Agent ← next** → (6) Reports

## Stack Deviation

This project deliberately deviates from the DAK default stack (Vue + EZ Design
System), by user decision:

- **Frontend:** Next.js (React) + TypeScript + Tailwind + shadcn/ui — *instead of*
  Vue 3 + EZ Design System.
- **AI:** Groq → NVIDIA NIM → OpenRouter failover (OpenAI-compatible) — *instead of*
  the Claude API. No Anthropic/Claude in the product.

Kept from DAK: FastAPI + SQLAlchemy 2 async + Postgres backend, structured JSON
logs, `/healthz` + `/readyz`, Docker Compose. No AED/currency (no billing in MVP).

**Alternative considered:** full-stack Next.js (TS end-to-end) — rejected because
the attainment engine and agentic loop are cleaner and independently testable in
Python.

## Deferred (phase 2+)

Student logins · indirect surveys · affiliated-college & engineering/NBA modes ·
ERP integrations · billing · CO-generator / mapping-suggester / question-tagger agents.
