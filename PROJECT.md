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

## Design & Plans

- Spec: `docs/superpowers/specs/2026-07-02-obe-platform-mvp-design.md`
- Plan 1 (this slice): `docs/superpowers/plans/2026-07-02-foundation-and-org-hierarchy.md`
- Plan roadmap: (1) Foundation & Org Hierarchy → (2) Outcomes & Mapping →
  (3) Assessment & Marks Import → (4) Attainment Engine → (5) CQI Agent → (6) Reports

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
