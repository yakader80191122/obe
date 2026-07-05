# User & Access Management — Design Spec (Plan 7)

**Date:** 2026-07-05
**Status:** Approved (brainstorming) → ready for implementation planning
**Parent spec:** `docs/superpowers/specs/2026-07-02-obe-platform-mvp-design.md` §2 (roles), §7.1 (role scoping)
**Program:** Phase A (operable MVP), plan 2 of 3. Consumes Plans 1–6 (merged).

---

## 1. Summary

Make the platform operable without seed scripts: **staff user management** (create/list/deactivate/reset IQAC/HOD/Faculty with a role hierarchy), **college-admin bootstrap** (Super Admin provisions a college's first IQAC), **faculty↔course assignment**, and a real **frontend auth guard**. This closes the long-tracked "no user CRUD / no UI" gaps from Plans 1–2.

---

## 2. Key decisions

| Decision | Choice | Why |
|---|---|---|
| **Provisioning hierarchy** | Super Admin → IQAC (per college); IQAC → HOD/Faculty; HOD → Faculty | Mirrors the org chart; each creator only makes roles below them, in their own college. |
| **Passwords** | Admin sets the initial password on create; IQAC can reset | No email/invite infra until Plan 14; simplest usable flow. |
| **Deactivation** | Soft `is_active` flag (no hard delete) | Users are audit subjects (who approved a CQIAction); never destroy. Inactive → login 401. |
| **Faculty↔course** | Build assignment **data + API + UI** now; **defer write-enforcement** ("Faculty writes only assigned courses") to **Plan 14** | Enforcement is an authorization rewrite across many faculty-write routes; cleaner as a dedicated hardening pass. Data model lands now so Plan 8 UI + Plan 14 enforcement can build on it. |
| **college_id integrity** | Add CHECK `role='super_admin' OR college_id IS NOT NULL` | The tracked Plan-1 backlog item; now that user CRUD lands, enforce it at the DB. |
| **Outcome/course create-forms** | NOT here — moved to Plan 8 (UI overhaul rebuilds those pages) | Keeps Plan 7 focused on users & access. |

---

## 3. Data model

### 3.1 Modified: `User`
- Add `is_active: bool` — `default=True, server_default="true"`.
- Add table CHECK `ck_user_college_required`: `role = 'super_admin' OR college_id IS NOT NULL`.
- Migration backfills existing rows (all active; all satisfy the check since Super Admin has null college_id and staff have one).

### 3.2 New: `CourseAssignment` (tenant-scoped)
| Column | Type | Notes |
|---|---|---|
| `id` | int PK | |
| `tenant_id` | int | `TenantMixin` |
| `user_id` | int FK users.id | the Faculty |
| `course_id` | int FK courses.id | |
| timestamps | | `TimestampMixin` |
Unique `(user_id, course_id)` → `uq_course_assignment`.

### 3.3 Auth change
`get_current_user` (`app/auth.py`) rejects a user whose `is_active` is False → 401 (same message as an unknown session, to avoid leaking account state).

---

## 4. API

### 4.1 College-admin bootstrap (Super Admin)
- `POST /colleges/{college_id}/admin` `{email, password}` → creates an **IQAC** `User` with `college_id = college_id`. Super Admin only. 404 if the college doesn't exist. 409 if the email already exists.

### 4.2 Staff users (tenant-scoped)
- `POST /users` `{email, password, role}` — creator role rules: **IQAC** may create `HOD`/`FACULTY`; **HOD** may create `FACULTY`; any other target role → 403. `college_id` is forced to the creator's tenant (never taken from the body). 409 on duplicate email. Password hashed via `app.security.hash_password`.
- `GET /users` → list users in the caller's college (IQAC/HOD). Ordered by id.
- `PATCH /users/{user_id}` `{is_active?, password?}` — IQAC only; tenant-scoped (`require_owned`-style 404 for other tenants); **cannot deactivate self** (422/403); `password` re-hashes.

### 4.3 Faculty↔course assignment
- `POST /courses/{course_id}/faculty` `{user_id}` (IQAC/HOD) — assign; verifies the course is in the tenant, the user is in the tenant AND has role `FACULTY` (else 422), idempotent-safe on the unique constraint (409 on duplicate or return existing). 
- `GET /courses/{course_id}/faculty` (IQAC/HOD/FACULTY) → list assigned faculty (`user_id`, `email`).
- `DELETE /courses/{course_id}/faculty/{user_id}` (IQAC/HOD) → unassign (204; 404 if not assigned).

All queries `scoped(...)`; parent `require_owned` first → cross-tenant/unknown 404.

---

## 5. Frontend

- **`/users` — Users & Access page** (`app/users/page.tsx`): a table of the college's users (email · role · active) with **create-user** form (role select constrained to what the current role may create), **deactivate/reactivate** toggle, and **reset-password**. Uses `api.me()` to know the caller's role.
- **Faculty assignment**: a small section (on the course page or the users page) to assign/unassign faculty to a course.
- **Auth guard** (`components/AuthGuard.tsx` or a layout effect): on app load / any `401` from `req()`, redirect to `/login`. Replace the existing silent `.catch(() => {})` on protected pages with the guard so an expired session lands on login instead of a blank page.

---

## 6. Testing (parent §9)

- **API:** college-admin bootstrap (Super Admin creates IQAC; non-super → 403; unknown college → 404; dup email → 409). Staff create role matrix: IQAC→FACULTY ok, IQAC→IQAC forbidden, HOD→FACULTY ok, HOD→HOD forbidden, FACULTY→anything 403; `college_id` always forced to tenant (a body `college_id` is ignored); cross-tenant list isolation. PATCH deactivate + can't-deactivate-self + reset-password. **Inactive user → login 401.** Assignment: assign a FACULTY ok, assigning a non-FACULTY user → 422, list, delete, cross-tenant 404, duplicate handling.
- **Frontend:** users page renders the list + create form (Vitest); the auth guard redirects on a simulated 401.
- Finish-line: `mypy`, `ruff`, `tsc`, `eslint`, live smoke (Super Admin creates a college + IQAC; that IQAC logs in, creates a Faculty, assigns them a course; deactivate blocks login).

---

## 7. Deferred (documented)

- **Faculty-write enforcement** ("Faculty writes only to assigned courses") → Plan 14 (security hardening).
- **Email invite / password-reset-by-email / "must change on first login"** → Plan 14 (needs email infra).
- **Outcome/course/PSO/PEO create-forms + PO↔PEO editor** → Plan 8 (UI overhaul).
- **Per-department HOD scoping** (HOD limited to their department's faculty/courses) — HODs currently act college-wide; department-scoping is a later refinement (User has no department_id).

---

## 8. Module fit

New `routers/users.py` + an assignment router (extends `routers/courses.py` or a new `routers/assignments.py`); `models/user.py` (add `is_active`) + a new `models/access.py` (`CourseAssignment`); `schemas/users.py`. `auth.py` gains the `is_active` check. Follows existing router/tenancy patterns.
