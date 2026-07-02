# OBE Platform — MVP Design Spec

**Date:** 2026-07-02
**Status:** Approved (brainstorming) → ready for implementation planning
**Author:** Claude Code + user (brainstorming session)

---

## 1. Summary

A **multi-tenant SaaS** for **Outcome-Based Education (OBE)** targeting **UGC-autonomous arts & science colleges in India** (Tamil Nadu first). The MVP implements the **direct-attainment loop** end-to-end for a single college → program → regulation, topped with **one AI agent**: a Gap-analysis & Continuous-Quality-Improvement (CQI) loop that embodies the OBE continuous-improvement cycle as an agentic loop.

OBE measures student performance against predetermined outcomes (knowledge, skills, attitudes) rather than time-in-class. Autonomous colleges are the first target because they set both internal and end-semester exams, so the platform owns the full question-wise marks pipeline and the attainment math is *exact*.

---

## 2. MVP Scope

### In scope
Program setup → PEOs/POs/PSOs → Courses → COs (Bloom-tagged K1–K6) → **CO↔PO/PSO mapping matrix** → assessment definitions with **question↔CO↔Bloom tagging** → **question-wise marks (Excel/CSV import + in-app grid)** → **CO attainment** → **PO/PSO rollup** → **gap analysis** → **CQI agentic loop** → **NAAC-ready reports**.

### Roles (login users)
- **Super Admin** (platform owner) — provisions tenant colleges. Thin, cross-tenant.
- **College Admin / IQAC Coordinator** — sets up college, programs, POs/PSOs, regulation config; oversees attainment across departments.
- **HOD** — manages department courses, faculty assignments; reviews department attainment & gaps.
- **Faculty** — defines COs, does CO-PO mapping, tags questions, enters/imports marks.

### Explicitly deferred (phase 2+)
Student logins · indirect surveys (course-exit / alumni / employer) · affiliated-college & engineering/NBA-12-PO modes · ERP integrations · billing/subscriptions · CO-generator / mapping-suggester / question-tagger AI agents.

**Note on schema future-proofing:** `AttainmentConfig` carries `direct/indirect` and `external/internal` weight knobs now (defaults: direct=100%, external=80%) so phase-2 surveys drop in without a migration — but no UI is built for indirect in the MVP.

---

## 3. Tech Stack — **Stack Deviation from DAK defaults**

This is a deliberate, user-approved deviation from the DAK default (Vue + EZ Design System).

| Layer | Choice | Rationale |
|---|---|---|
| **Frontend** | Next.js (React) + TypeScript, App Router | User preference; strong ecosystem for data-heavy admin UIs |
| **Styling** | Tailwind CSS + shadcn/ui | Standard fast Next.js path |
| **Backend** | FastAPI + SQLAlchemy 2 (async) + Pydantic | Attainment math + agent loop are more robust and independently testable in Python |
| **Database** | PostgreSQL 16 (Docker) | Relational, rollup-heavy model; SQLite insufficient |
| **AI** | **Groq** primary → **NVIDIA NIM** → **OpenRouter** fallback | All OpenAI-compatible; one client abstraction with auto-failover. *No Anthropic/Claude in the product.* |
| **Multi-tenancy** | Shared DB, shared schema, `tenant_id` per row, strict query-scoping | Cheapest SaaS-MVP model; graduate to schema-per-tenant later if a large customer demands isolation |

**Alternative considered:** full-stack Next.js (TS end-to-end). Rejected — the numeric engine and agentic loop are cleaner and more testable in Python, and separating the calc engine keeps it independently auditable.

**No currency/billing** in MVP (Super Admin provisions tenants manually) — the DAK AED default is **not** pulled in.

---

## 4. Domain Model

All entities carry `tenant_id` (= College). **Regulation-year is the versioning anchor** — autonomous colleges revise curricula on a cycle (~3–4 years); a cohort is assessed under the regulation it was admitted into for its entire program. Everything (POs/PSOs, courses, thresholds, mappings) forks under a new regulation; old cohorts keep theirs. This matches NAAC evidence requirements.

- **College** (tenant) → **Department** → **Program** → **Regulation** (e.g. "RCS 2024" — versioning anchor).
- **PEO**, **PO**, **PSO** (per program/regulation) · **PO↔PEO** mapping.
- **Course** (per regulation; credits, Part I–V category) → **CO** (4–6, each tagged Bloom level K1–K6).
- **CO↔PO** and **CO↔PSO** mapping matrix (correlation weight 1/2/3).
- **AttainmentConfig** (per regulation/program): target %, attainment-level bands (L0/L1/L2/L3), method (band | average-%), direct/indirect weight, external/internal weight. *Bands and 80/20 blends configurable; band method is the default.*
- **Student**, **Enrollment** (student↔course↔term).
- **Assessment** (internal test / assignment / end-sem) → **Question** (max marks, tagged CO + Bloom) → **Mark** (student × question).
- **COAttainment**, **POAttainment** (computed, stored per term/regulation).
- **CQIAction** (gap → action → follow-up next cycle; owned/approved by human).
- **User** (Super Admin, College Admin/IQAC, HOD, Faculty) with role + college scope.

---

## 5. Attainment Engine (deterministic, auditable)

The calculation engine is **pure Python functions with zero I/O**. The LLM never does arithmetic — attainment numbers must be reproducible and audit-defensible.

### 5.1 CO attainment (direct) — attainment-level band method (default)
For each CO, pool every question tagged to it across assessments:
1. Compute each student's total on that CO's questions.
2. Apply a **target mark** per CO (default 60% of max).
3. Count the **% of students who cleared the target**.
4. Map that % to a **level band** from `AttainmentConfig` (default: ≥70% students → L3; 60–70% → L2; 50–60% → L1; else L0).
5. **Internal vs external blend:** default 80% end-sem / 20% internal, configurable.

Alternate method (`average-%`) available per-regulation config; band is the default.

### 5.2 PO / PSO attainment (rollup)
Weighted rollup of CO levels through the CO↔PO/PSO correlation matrix:

```
PO_attainment = Σ(CO_level × mapping_weight) / Σ(mapping_weight)
```

across all contributing COs (all courses in the program under that regulation). Direct/indirect blend applies (100% direct in MVP). Result compared to target → **gap**.

---

## 6. CQI Agent (the one MVP AI feature)

The OBE continuous-improvement loop expressed as an agentic loop. Runs after attainment is computed for a term. **Human approval on every write** — `CQIAction` records are accreditation audit-trail artifacts and must be owned/signed off by faculty/HOD, never auto-committed by the agent.

**Loop:**
1. **Observe** — read-only tools query computed CO/PO attainment + targets.
2. **Diagnose** — find below-target COs/POs; drill into which questions / Bloom K-levels underperformed; draft a root-cause hypothesis.
3. **Propose** — draft `CQIAction`s in NAAC/NBA-evidence language ("introduce tutorial on CO2 K3-level problem-solving…"). Faculty/HOD accept or edit.
4. **Close the loop** — next cycle, check whether each prior gap improved; mark the action *effective / ineffective*. Produces the evidence chain accreditors require.

**Agentic-loop engineering:** structured tool-calling. Read tools query attainment data; write tools draft `CQIAction` records (gated by human approval). Loop terminates when no below-target outcomes remain or all gaps have a follow-up. The LLM narrates and proposes; the engine computes.

---

## 7. Architecture

```
Next.js (React/TS, App Router)  ──HTTP/JSON──▶  FastAPI (Python)  ──▶  PostgreSQL 16
  UI/SSR, role-based layouts,                     attainment engine +          (shared schema,
  marks grid, CO-PO matrix,                       agent orchestration +        tenant_id per row)
  dashboards, report views                        import/report services
                                                        │
                                                        ▼
                                          AI client abstraction (OpenAI-compatible)
                                          Groq → NVIDIA NIM → OpenRouter  (auto-failover)
```

### 7.1 Multi-tenancy enforcement
Tenant scope is **injected, not remembered**. A FastAPI dependency resolves `(current_user, tenant_id)` from the session. A **repository/query base layer auto-applies `WHERE tenant_id = :tenant`** so no route can forget it. Role scoping layers on top: Faculty → only assigned courses; HOD → only their department; IQAC → whole college; Super Admin → the only cross-tenant role, explicitly separated.

### 7.2 Backend module decomposition (each independently testable; respect DAK file caps)
- **`auth` + `tenancy`** — password/session dependency, tenant + role scoping.
- **`models`** — SQLAlchemy 2 async, grouped by aggregate (org, outcomes, assessment, attainment, cqi).
- **`engine`** — pure functions, zero I/O: `co_attainment`, `po_rollup`. The auditable core.
- **`imports`** — Excel/CSV template generation, parse, validation, grid-patch.
- **`agent`** — CQI loop, tool definitions, provider client + failover.
- **`reports`** — CO/PO attainment sheets, gap analysis, CQI action register → PDF/Excel export.
- **`routers`** — thin, one per resource; `main.py` stays a thin aggregator.

### 7.3 Frontend structure
App Router with role-based layouts; shadcn/ui components; key custom surfaces: the **marks grid** (spreadsheet-like editor), the **CO-PO/PSO matrix editor**, and **attainment dashboards** + report views.

### 7.4 AI failover client
One `LLMClient` over the OpenAI-compatible surface. Chain Groq → NVIDIA NIM → OpenRouter with per-provider model config, timeouts, retry + circuit-break, and **structured outputs** (JSON schema / tool-calling) returning typed `CQIAction` drafts. Provider identity logged per call.

### 7.5 DAK baselines kept (under deviation)
Structured JSON logs (`ts`, `level`, `logger`, `msg`, `extra`) · `/healthz` + `/readyz` · Sentry hook wrapped-but-disabled (`SENTRY_DSN`) · Docker Compose for FastAPI + Postgres.

---

## 8. Data Flow (marks → improvement)

1. Faculty defines assessment + questions (tagged CO + Bloom).
2. Platform generates a pre-formatted Excel template (rows = students, columns = questions pre-tagged to CO/Bloom).
3. Faculty fills offline, uploads → parse + validate → `Mark` rows; in-app grid for fixes.
4. Engine computes `COAttainment` → rolls up to `POAttainment` per term/regulation.
5. Dashboards show attainment vs. target; gaps highlighted.
6. CQI agent observes results → proposes `CQIAction`s → human approves.
7. Next cycle: agent checks whether gaps closed → marks actions effective/ineffective.
8. Reports export the full evidence chain (NAAC-ready).

---

## 9. Testing Strategy

- **Engine:** unit tests with hand-computed attainment fixtures — golden path + edges (empty marks, all-below-target, single-student, single-question CO).
- **API:** per-router tests including a **cross-tenant isolation test** (tenant A cannot read tenant B).
- **Agent:** loop tested against a **mocked provider** returning canned structured outputs — no live LLM calls in CI.
- **Import:** round-trip — template generation → fill → parse → validation (incl. malformed/misaligned files).

Finish-line checklist per DAK: type check (`mypy`, `tsc --noEmit`), lint (`ruff`, `eslint`), tests (`pytest`, `vitest`), tests for new code, no secrets in diff, docs updated.

---

## 10. Open Items / Assumptions to Validate During Build

- Exact default level-band thresholds should be confirmed against a real target-college's OBE manual once a design partner exists (defaults chosen from published TN autonomous-college practice).
- PDF report layout will follow a common NAAC AQAR-style format; refine with a real sample when available.
- Git repo is **not yet initialized** in `C:\Users\yasee\projects\obe` — initialize before first implementation commit.
