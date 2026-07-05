# OBE Platform — End-to-End User Stories (All Roles)

Full role-by-role user stories for the OBE MVP, **grounded in the actual role gating in
the code** (`require_roles(...)` per endpoint) and **verified live** against the running
stack (Postgres `:5434` · FastAPI `:8000` · Next.js `:3000`).

- **Verified:** 2026-07-05
- **Evidence:** 46/46 per-role API assertions + 7/7 IQAC browser stories + 4/4 role-UI
  browser checks — **all green**. Repro steps at the bottom.

---

## Roles & permission model (as enforced in `app/tenancy.py` + routers)

| Role | Scope | Can do | Cannot do |
|------|-------|--------|-----------|
| **Super Admin** | Cross-tenant (no `college_id`) | Provision tenants: `POST/GET /colleges` | Everything tenant-scoped — `get_tenant_id` explicitly **403s** super admin |
| **IQAC** (College Admin) | One tenant | The full loop: org hierarchy, outcomes, courses/COs, CO-PO/PSO mapping, roster, enrollments, assessments/questions, marks, attainment — **and is the only role that can write attainment config** | Cross-tenant / other tenants' data |
| **HOD** | One tenant | Everything IQAC can, **except writing attainment config** (read-only there) | Write attainment config; cross-tenant data |
| **Faculty** | Course level | Courses/COs, CO-PO/PSO mapping (read+write), assessments/questions, marks, attainment (read) | Org hierarchy, outcomes (PEO/PO/PSO), roster, enrollments, attainment-config |

Auth is a signed **session cookie** (`credentials: include`); no session → **401**; wrong
role → **403 "Insufficient role"**.

### Test credentials (demo tenant `DEMO`, `college_id=1`)

| Role | Email | Password | Notes |
|------|-------|----------|-------|
| Super Admin | `admin@obe.io` | `change-me` | Bootstrapped from env on startup |
| IQAC | `iqac@demo.edu` | `pw` | Seeded by `scripts/seed_demo.py` |
| HOD | `hod@demo.edu` | `pw` | Seeded by `scripts/seed_demo.py` |
| Faculty | `faculty@demo.edu` | `pw` | Seeded by `scripts/seed_demo.py` |

> `scripts/seed_demo.py` now creates one staff user **per role** (IQAC/HOD/Faculty), all
> with password `pw`, scoped to the demo tenant — so a fresh `python -m scripts.seed_demo`
> reproduces every role login above.

Legend: **UI** = a frontend route exists · **API-only** = capability exists at the API but
has no frontend yet (data bootstrapped via `scripts/seed_demo.py`).

---

## Super Admin

> As a Super Admin, I provision colleges (tenants) and I am fully walled off from any
> single tenant's academic data.

| # | User story | Endpoint(s) | Surface | Verified |
|---|-----------|-------------|---------|----------|
| SA-1 | I can sign in and see I have no tenant scope (`college_id: null`) | `POST /auth/login`, `GET /auth/me` | UI (login) | ✅ login 200; browser: lands on `/org` with an **empty** Departments list |
| SA-2 | I can provision a new college and list all colleges | `GET /colleges` → 200, `POST /colleges` → 201 | API-only | ✅ 200 / 201 |
| SA-3 | I am blocked from every tenant-scoped route | `GET /org/departments`, `GET /courses/{id}/attainment` | — | ✅ **403** on both |

**Acceptance:** SA-2 returns the created tenant with `id/code`; SA-3 must never leak
tenant data. All green.

---

## IQAC (College Admin) — owns the full attainment loop

> As IQAC, I run the whole direct-attainment loop end to end for my college and I am the
> only one who sets the attainment thresholds.

| # | User story | Endpoint(s) | Surface | Verified |
|---|-----------|-------------|---------|----------|
| IQ-1 | Sign in and land on the org view | `POST /auth/login` → `/org` | UI | ✅ redirect to `/org`, lists "CSE — Computer Science" |
| IQ-2 | Build the org hierarchy (Dept → Program → Regulation) | `GET/POST /org/{departments,programs,regulations}` | API-only | ✅ 200 (reads); POST paths role-gated to IQAC/HOD |
| IQ-3 | Define outcomes (PEO/PO/PSO) and the PO↔PEO map | `GET/POST /regulations/{id}/{peos,pos,psos,po-peo-map}` | UI (POs on `/regulations/{id}/outcomes`) + API | ✅ 200 |
| IQ-4 | Create courses and Bloom-tagged COs | `GET /regulations/{id}/courses`, `GET /courses/{id}`, `GET/POST /courses/{id}/cos` | API-only | ✅ 200 |
| IQ-5 | Fill the CO-PO / CO-PSO correlation matrix | `GET/POST/DELETE /courses/{id}/co-po-map`, `.../co-pso-map` | **UI** `/courses/{id}/matrix` | ✅ 200; browser: full matrix with PO1-PO3 + PSO1 |
| IQ-6 | Manage the roster and enroll students | `GET/POST /regulations/{id}/students`, `GET/POST /courses/{id}/enrollments` | API-only | ✅ 200 |
| IQ-7 | Create assessments/questions and enter marks (grid + Excel import) | `.../assessments`, `.../questions`, `GET/POST /assessments/{id}/marks`, `.../marks/{template,import}` | **UI** `/assessments/{id}/marks` | ✅ 200; browser: marks grid renders Q1/5, Q2/10, both students |
| IQ-8 | View CO attainment and the PO/PSO rollup | `GET /courses/{id}/attainment`, `GET /regulations/{id}/attainment/po` | **UI** `/courses/{id}/attainment`, `/regulations/{id}/attainment` | ✅ 200; browser: CO1 3.00 (100.0%), CO2 1.00 (50.0%); PO1/PO2 3.00, PO3 1.00, PSO1 3.00 |
| IQ-9 | **Set attainment config** (targets, band thresholds, weights) | `GET/PUT /regulations/{id}/attainment-config` | API-only | ✅ read 200, **write 200 (IQAC-only)** |

**Acceptance:** IQ-8 shows band levels **with the raw cohort %** beside them (feature
added this session), empty-state when a regulation has no outcomes; IQ-9 write succeeds
only for IQAC.

---

## HOD — same as IQAC, minus config-write

> As an HOD, I do everything IQAC does for my department's data, but I cannot change the
> attainment thresholds (that's IQAC's call).

| # | User story | Endpoint(s) | Surface | Verified |
|---|-----------|-------------|---------|----------|
| HOD-1 | Sign in and land on the org view | `POST /auth/login` | UI | ✅ browser: `/org` shows departments |
| HOD-2 | Access the org hierarchy | `GET /org/departments` | API-only | ✅ 200 |
| HOD-3 | Read/define outcomes | `GET /regulations/{id}/pos` | UI + API | ✅ 200 |
| HOD-4 | Manage roster & enrollments | `GET /regulations/{id}/students`, `GET /courses/{id}/enrollments` | API-only | ✅ 200 |
| HOD-5 | Fill the matrix and read attainment | `/courses/{id}/matrix`, `/courses/{id}/attainment` | UI | ✅ 200; browser: **full** matrix (PO1-PO3 visible) |
| HOD-6 | Read attainment config but **not** write it | `GET` config → 200, `PUT` config → **403** | API-only | ✅ read 200, **write 403** |

**Acceptance:** HOD-6 is the defining boundary — read yes, write no. Green.

---

## Faculty — course-level teaching only

> As Faculty, I teach a course: I map my COs, set assessments, enter marks, and view my
> course's attainment. I don't touch org structure, program outcomes, or rosters.

| # | User story | Endpoint(s) | Surface | Verified |
|---|-----------|-------------|---------|----------|
| FAC-1 | Sign in | `POST /auth/login` | UI | ✅ 200 |
| FAC-2 | Read my courses and COs | `GET /regulations/{id}/courses`, `GET /courses/{id}`, `GET /courses/{id}/cos` | API-only | ✅ 200 |
| FAC-3 | Read/write the CO-PO map | `GET/POST/DELETE /courses/{id}/co-po-map` | UI `/courses/{id}/matrix` | ✅ 200 (data endpoint) |
| FAC-4 | Create assessments & questions | `.../assessments`, `.../questions` | API-only | ✅ 200 |
| FAC-5 | Enter marks (grid + Excel) | `GET/POST /assessments/{id}/marks`, `.../import` | **UI** `/assessments/{id}/marks` | ✅ 200; browser: marks grid loads |
| FAC-6 | View CO attainment for my course | `GET /courses/{id}/attainment` | UI | ✅ 200 |
| FAC-B | Blocked from org, outcomes, roster, enrollments, config-write | those endpoints | — | ✅ **403 on all 5** |

**Acceptance:** FAC-B enforces the course-only boundary. Green.

---

## ⚠️ Cross-role finding (frontend ↔ contract gap)

**The CO-PO matrix page is broken for Faculty.** `/courses/{id}/matrix` calls
`GET /regulations/{id}/pos` (and `/psos`) to render the column headers — but **Faculty is
403'd from the outcomes endpoints** (they're IQAC/HOD-only). The page wraps the fetch in
`.catch(() => {})`, so the error is swallowed and Faculty sees an **empty matrix** (just the
`CO \ PO` header — no PO columns, no CO rows), even though Faculty *is* allowed to write
CO-PO weights.

- **Verified in browser:** HOD matrix → `CO \ PO  PO1 PO2 PO3 …` (full). Faculty matrix →
  `CO \ PO` only (empty stub). Screenshots: `role-hod-matrix.png`, `role-faculty-matrix.png`.
- **Impact:** Faculty — the role that most needs to fill the matrix — cannot use the matrix UI.
- **Options (not yet actioned, no backend change was in scope):**
  1. **Backend:** add `Role.FACULTY` to the outcomes GET routes (read-only) so Faculty can
     see PO/PSO columns. Most direct fix.
  2. **Frontend:** surface the swallowed error as an explicit "You don't have access to
     program outcomes — ask your HOD/IQAC" state instead of a silent empty matrix.

---

## Verification summary

| Suite | What | Result |
|-------|------|--------|
| Per-role API matrix | 46 assertions across 4 roles (positive capabilities + 403 boundaries + 401 no-session) | **46/46 pass** |
| IQAC browser stories | login, valid/invalid login, CO attainment (%), PO/PSO rollup, empty-state, unauth error | **7/7 pass** |
| Role-UI browser checks | super/HOD/Faculty logins, HOD full matrix, Faculty marks, Faculty empty-matrix finding | **4/4 pass** |

### Reproduce

```bash
# stack must be up: docker compose up -d db ; backend on :8000 ; frontend on :3000
# 1. per-role API matrix (bash + curl)
bash scratchpad/verify_roles.sh          # -> "46 passed / 0 failed"

# 2. browser stories (Playwright, cached Chromium)
NODE_PATH=<npx-playwright>/node_modules node scratchpad/drive.mjs         # IQAC UI, 7/7
NODE_PATH=<npx-playwright>/node_modules node scratchpad/drive_roles.mjs   # roles, 4/4
```

> Test artifacts were cleaned up after verification: the throwaway `VERIFY1` college and the
> empty `R2099-EMPTY` regulation were deleted; the demo tenant is back to its seeded state.
> The `hod@demo.edu` / `faculty@demo.edu` users are now created by `scripts/seed_demo.py`
> (one staff user per role), so every role login is reproducible from a fresh seed.
