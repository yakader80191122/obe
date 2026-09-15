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

- **2026-09-10** — Indirect Attainment & Combined Attainment Engine (Sections E & F)
  complete. Built Likert 1–5 Survey Engine (`Survey`, `SurveyQuestion`, `SurveyResponse`,
  `SurveyAnswer` models + Alembic migration) for Course Exit, Graduate Exit, Alumni &
  Employer surveys. Pure math functions in `app/engine/attainment.py` compute
  mean Likert metric % and convert to attainment levels (Level 0, 1, 2, 3), blending
  Direct Attainment (80%) + Indirect Attainment (20%) into a unified score. API endpoints
  (`POST/GET /surveys`, `POST /surveys/{id}/responses`, `GET /courses/{id}/indirect-attainment`)
  and frontend UI (`/surveys` management, `/surveys/[id]/fill` public rating page, and
  updated `AttainmentTable` with Direct 80%, Indirect 20%, and Combined columns).
  174 backend tests green, Next.js build clean with 0 errors.

- **2026-07-05** — Plan 7 (User & Access Management) complete on branch

  `feat/user-access`. `User.is_active` (default true) + a `college_id NOT NULL`
  CHECK for non-Super-Admin users (closes the Plan 1/2 security-backlog item)
  + a new `CourseAssignment` model/migration linking a Faculty user to a
  course they teach (tenant-scoped, unique on `user_id`+`course_id`).
  Inactive users are rejected at authentication (401 on login and
  `/auth/me`). User CRUD: college-admin bootstrap (`POST
  /colleges/{id}/admin` creates the first IQAC for a tenant, Super-Admin-only)
  plus a role-hierarchy-scoped `POST/GET/PATCH /users` (IQAC creates
  HOD/Faculty, HOD creates Faculty; forced-tenant on create; 409 on duplicate
  email; a caller cannot deactivate themselves). Faculty-course assignment
  API (`POST/GET/DELETE /courses/{id}/faculty`, 422 if the target user isn't
  FACULTY, 404 cross-tenant). Frontend: a Users & Access admin page
  (list/create/deactivate/reset + faculty-course assign), gated
  Deactivate/Reset to IQAC callers (HOD gets read-only list), and an auth
  guard that redirects to `/login` on 401 app-wide. **Deferred:**
  faculty-WRITE enforcement (a Faculty user editing only their assigned
  courses' marks/questions) is carried but unenforced — deferred to Plan 14;
  the faculty-assignment UI (assigning faculty to a course from the course
  page, versus today's Users-page-only flow) is deferred to Plan 8.
  `scripts/seed_demo.py` extended: `CourseAssignment` now links the existing
  demo `faculty@demo.edu` user to the demo `CS101` course, plus a printed
  `/users` URL — verified clean against a fresh DB (`alembic downgrade
  base && upgrade head && seed_demo`), exit 0, DB left seeded for the live
  smoke. 156 backend tests + 16 frontend tests green; ruff/mypy
  (pre-existing openpyxl/passlib import-untyped stub notes only)/tsc/eslint
  clean. Not yet merged to `main`. **Next: Plan 8 — UI/UX overhaul.**

- **2026-07-05** — Plan 6 (Reports) complete on branch `feat/reports`. A
  downloadable, NAAC-ready multi-sheet Excel workbook per regulation — Summary,
  CO Attainment, PO/PSO Attainment, Gap Analysis, and CQI Action Register — all
  computed on-demand, with no new tables. `app/reports/excel.py` is a pure
  zero-DB/zero-clock openpyxl builder (`ReportData`/`CORow`/`OutcomeRow`/
  `GapRow`/`CQIRow` dataclasses → `build_attainment_workbook` bytes; generated
  date passed in as a string), mirroring the existing pure `app/imports/excel.py`.
  `app/services/reports.py` assembles `ReportData` by reusing the Plan 4
  attainment service (`compute_course_co`, `compute_po`, `config_for_regulation`)
  and the Plan 5 `CQIAction` rows — no attainment math is duplicated. Status
  rule is verbatim across sheets: `"No data"` if `level is None`, `"Met"` if
  `level >= target_level`, else `"Gap"`; levels render to 2 decimals, `None`
  renders as the em-dash `"—"`. API: `GET
  /regulations/{id}/reports/attainment.xlsx` (IQAC/HOD/Faculty), tenant-scoped
  via `require_owned(Regulation)` first (cross-tenant/unknown = 404), streamed
  as `StreamingResponse` with a `Content-Disposition` filename. Frontend: a
  "Download attainment report" link on the outcomes page via a new
  `reportUrl(regId)` helper in `api.ts`. **MVP decisions:** Excel only — PDF
  export deferred; no persisted snapshot/trend tables (reports are computed
  fresh from live data every time, consistent with Plan 4's on-demand
  philosophy). 142 backend tests + 11 frontend tests green; ruff/mypy
  (pre-existing openpyxl/passlib stub notes only)/tsc/eslint clean. Not yet
  merged to `main`. **This closes the direct-attainment-loop MVP (Plans 1–6);
  the full-product program (Tiers A–D, Plans 7+) is now underway.**

- **2026-07-05** — Plan 5 (CQI Agent) complete on branch `feat/cqi-agent`. An
  OpenAI-compatible LLM failover client (`app/agent/llm.py`: Groq → NVIDIA NIM
  → OpenRouter, skips providers with no key configured, records which
  `provider` answered, raises `NoProviderAvailable` when none do, structured
  JSON output, injectable transport for tests) backs an engine-driven CQI
  agent (`app/agent/cqi.py`): `find_gaps` reuses the pure Plan 4 attainment
  engine + `co_breakdown` to locate below-target COs/POs/PSOs against
  `AttainmentConfig.target_level` (new column, default 2.0) and their
  question/Bloom evidence, purely and with zero I/O beyond reads; `run_cqi`
  drafts one `CQIAction` (new model + migration: diagnosis/action prose,
  `provider`, `DRAFT`/`APPROVED`/`REJECTED` status) per gap via the LLM
  client, upserting on `(regulation, term, target_kind, target_id)` without
  ever clobbering an already-approved/rejected row. API:
  `POST /regulations/{id}/cqi/run` (IQAC/HOD), `GET .../cqi` list
  (IQAC/HOD/Faculty), `PATCH /cqi/{id}` human approve/reject setting
  `approved_by` (`effective`/`ineffective` statuses rejected as direct input),
  503 when no LLM provider is configured, all tenant-scoped. Frontend: a CQI
  review page (`CQIActionCard` list, run button, approve/reject/edit-then-decide
  flow) wired to `api.ts`. This closes the Observe → Diagnose → Propose loop;
  Close-the-loop (marking actions effective/ineffective next cycle) and
  persisted snapshot tables are deliberately deferred — carried in the model
  but unused in MVP. **MVP decisions:** a gap is any CO/PO/PSO whose computed
  level falls below `AttainmentConfig.target_level` (no separate "at-risk"
  band); `term` is recorded as a plain label on the run, not filtered/derived;
  every LLM-drafted action requires human approval before being trusted
  (draft-only writes, no auto-approve); provider keys are env-only, never
  persisted or logged. Extended `scripts/seed_demo.py` with one printed CQI
  URL — the existing seed already produces a gap under the new default target
  (CO2 attains L1 = 1.0, PO3 = 1.0, both below `target_level=2.0`), so no new
  marks were needed; verified clean against a fresh DB
  (`alembic downgrade base && upgrade head && seed_demo`), confirmed 2 gaps
  (CO2, PO3) via `find_gaps`, and printing the new `/regulations/{id}/cqi`
  URL. 132 backend tests + 11 frontend tests green; ruff/mypy (pre-existing
  openpyxl/passlib stub notes only)/tsc/eslint clean. Not yet merged to
  `main`. **Next: Plan 6 — Reports.**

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
  (5) CQI Agent ✅ → (6) Reports ✅ — **direct-attainment-loop MVP complete;
  full-product program (Tiers A–D, Plans 7+) underway** →
  (7) User & Access Management ✅ → (8) UI/UX overhaul ← next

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
