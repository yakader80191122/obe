# CQI Agent — Design Spec (Plan 5)

**Date:** 2026-07-05
**Status:** Approved (brainstorming) → ready for implementation planning
**Author:** Claude Code + user (brainstorming session)
**Parent spec:** `docs/superpowers/specs/2026-07-02-obe-platform-mvp-design.md` §6 (this refines it)
**Consumes:** Plan 4 Attainment Engine (`app/engine`, `app/services/attainment.py`), merged to `main` (`d32bf15`).

---

## 1. Summary

The **CQI (Continuous Quality Improvement) Agent** is the OBE MVP's one AI feature: it expresses the OBE continuous-improvement loop as a **Gap-analysis → action-proposal** cycle. After attainment is computed, the agent finds **below-target** COs/POs/PSOs, drills into *which questions and Bloom K-levels* underperformed, and drafts **`CQIAction`** records — a root-cause hypothesis plus a NAAC/NBA-evidence-language corrective action — for a human (Faculty/HOD/IQAC) to **approve, edit, or reject**. `CQIAction`s are accreditation audit-trail artifacts and are **never auto-committed**: every write is human-gated.

This slice builds **Observe → Diagnose → Propose**. **Close-the-loop** (marking a prior action *effective/ineffective* next cycle) and the `COAttainment`/`POAttainment` **snapshot tables** are deliberately deferred (see §9).

---

## 2. Key design decisions (locked in brainstorming)

| Decision | Choice | Why |
|---|---|---|
| **Agent architecture** | **A — engine-driven pipeline; LLM drafts** | The engine deterministically finds gaps and computes evidence; the LLM makes **one structured-output call per gap** to write prose. Bounded, reproducible, audit-defensible ("LLM narrates and proposes; the engine computes", parent §6). Clean seam to add live tool-calling later. Chosen over a multi-turn agentic tool-calling loop (non-deterministic, harder to bound/test, weaker audit story). |
| **Loop scope** | **Observe → Diagnose → Propose** | Close-the-loop needs ≥2 assessment cycles of real data to exercise; build the data model to support it, defer the closing logic. |
| **Snapshot tables** | **None this slice** | Each `CQIAction` carries its own gap context (target outcome, term, observed vs target level). The agent *observes* via Plan 4 compute-on-demand. Snapshot tables move to Reports (Plan 6), where historical trends need them. |
| **Gap threshold** | **`target_level` on `AttainmentConfig`** (additive migration, default 2.0) | The missing "what level must outcomes reach" knob. below-target ⇔ `computed_level < target_level`. |
| **Term** | **A recorded label, not a filter** | Plan 4 attainment aggregates all of a course's marks (not term-scoped). The agent acts on *current* attainment; `term` records which cycle the CQI action addresses. Term-scoped attainment deferred (Close-the-loop needs it anyway). |
| **Provider (MVP)** | **Groq → NVIDIA NIM → OpenRouter failover; Groq for the live smoke** | Parent §3/§7.4. All OpenAI-compatible; one client abstraction. No Anthropic/Claude in the product. |
| **Surface** | **API + thin review UI** | Matches the thin-UI pattern of Plans 2–4. |

---

## 3. Data model

### 3.1 New: `CQIAction` (tenant-scoped)
| Column | Type | Notes |
|---|---|---|
| `id` | int PK | |
| `tenant_id` | int | `TenantMixin` |
| `regulation_id` | int FK → regulations | cohort anchor |
| `term` | str(20) | cycle label (e.g. "2024-ODD") |
| `target_kind` | enum `CQITargetKind` (`co`\|`po`\|`pso`) | which outcome the gap is on |
| `target_id` | int | id of the CO / PO / PSO |
| `target_code` | str(20) | denormalized code (e.g. "CO2") — display/audit stability |
| `course_id` | int FK → courses, **nullable** | set when `target_kind == co`; null for PO/PSO |
| `observed_level` | float | attainment level at draft time |
| `target_level` | float | threshold missed (from config) |
| `diagnosis` | text | LLM root-cause hypothesis (human-editable) |
| `action` | text | LLM proposed action, NAAC language (human-editable) |
| `status` | enum `CQIStatus` | `draft`\|`approved`\|`rejected` (+ `effective`\|`ineffective` in the enum, **unused this slice**) |
| `provider` | str(20), nullable | which LLM provider produced the draft (audit, parent §7.4) |
| `approved_by` | int FK → users, nullable | set on approve/reject |
| timestamps | | `TimestampMixin` |

**Unique constraint** `(regulation_id, term, target_kind, target_id)` — one action per gap per term. Re-running the agent **upserts a `draft`** but must **never overwrite** an action already `approved`/`rejected` (a human decision is final until re-opened).

### 3.2 Modified: `AttainmentConfig` (Plan 4)
Add `target_level: float` (default **2.0**) — the gap threshold. Additive migration; `AttainmentConfigIn`/`Out` gain the field (validated `0 ≤ target_level ≤ 3`).

### 3.3 New enums (`app/enums.py`)
- `CQITargetKind(str, Enum)`: `CO="co"`, `PO="po"`, `PSO="pso"`
- `CQIStatus(str, Enum)`: `DRAFT="draft"`, `APPROVED="approved"`, `REJECTED="rejected"`, `EFFECTIVE="effective"`, `INEFFECTIVE="ineffective"`

---

## 4. Engine addition (stays pure, zero-I/O)

Extend `QuestionInput` with `bloom: str | None = None` (defaulted last field → existing positional constructions in tests keep working; the value is inert data, purity preserved).

Add a pure function to `app/engine/attainment.py`:
- `co_breakdown(co: COInput, params: AttainmentParams) -> COBreakdown`
  - `COBreakdown` (frozen dataclass): `co_id`, `questions: list[QuestionStat]`, `by_bloom: dict[str, float]`.
  - `QuestionStat` (frozen): `question_id`, `bloom: str | None`, `is_external: bool`, `max_marks`, `clearing_pct: float` (% of that question's cohort scoring ≥ `target_pct` of its max), `n_students`.
  - `by_bloom`: for each Bloom level present, the mean clearing % across its questions (the "which K-levels underperformed" signal).
  - Deterministic; unit-tested with hand-computed fixtures. This is the Diagnose evidence handed to the LLM.

`po_rollup` / `co_attainment` are unchanged.

---

## 5. LLM failover client (`app/agent/llm.py`)

`LLMClient` — async, over the OpenAI-compatible **chat completions** surface (`httpx.AsyncClient`), structured JSON output.

- **Provider chain** from config, default order **Groq → NVIDIA NIM → OpenRouter**. Per-provider config: `base_url`, `api_key` (env), `model`, `timeout`.
- `complete_structured(system, user, schema) -> (parsed: dict, provider: str)`:
  - Iterate providers **in order**; **skip** any with no configured key; on request failure (timeout / non-2xx / unparseable) → next provider; the succeeding provider's name is returned for the `provider` audit field.
  - Structured output requested via OpenAI-compatible `response_format` JSON mode; the response is validated against a Pydantic `CQIDraft {diagnosis: str, action: str}` (retry/next-provider on validation failure).
  - If **no provider has a key** → raise a typed `NoProviderConfigured` error (the run route maps it to **503**).
- **Injectable:** a `get_llm_client()` dependency yields the real client; tests override it with a mock returning canned `CQIDraft`s (no live calls in CI, parent §9). Provider identity logged per call (structured JSON logs).

**Config additions** (`app/config.py`): optional `groq_api_key`, `nvidia_api_key`, `openrouter_api_key`; per-provider model + base_url defaults; provider order; request timeout. **Boot never requires keys** (the agent is optional infra).

---

## 6. Agent service (`app/agent/cqi.py`)

- `find_gaps(session, tenant_id, regulation_id) -> list[Gap]`:
  - Load config (for `target_level` + banding params). Compute CO attainment per course (Plan 4 `compute_course_co`) and PO/PSO rollups (`compute_po`).
  - A `Gap` = any outcome with a non-null level `< target_level`. Each `Gap` carries `target_kind`, `target_id`, `target_code`, `course_id` (CO only), `observed_level`, `target_level`, and evidence:
    - CO gap → `co_breakdown` (§4).
    - PO/PSO gap → the contributing COs and their levels (from the rollup inputs), so the draft can point at weak COs.
- `run_cqi(session, tenant_id, regulation_id, term, client) -> list[CQIAction]`:
  - For each gap **without** an existing `approved`/`rejected` action for `(regulation, term, kind, id)`: build the prompt (OBE/NAAC system prompt + gap + evidence as JSON), call `client.complete_structured(...)`, **upsert** a `draft` `CQIAction` (record `provider`, `observed_level`, `target_level`, `target_code`, `course_id`).
  - Bounded by the finite gap list; **no gaps → returns `[]`** (spec termination). Existing approved/rejected actions are left untouched.

The LLM never computes numbers or decides what a gap is — it only writes `diagnosis`/`action` prose from the deterministic evidence.

---

## 7. API (`app/routers/cqi.py`, thin, tenant-scoped)

| Route | Role | Behavior |
|---|---|---|
| `POST /regulations/{id}/cqi/run` `{term}` | IQAC, HOD | `require_owned(Regulation)`; depends on injected `LLMClient` (→ 503 if unconfigured); runs `run_cqi`; returns the drafted/updated actions. |
| `GET /regulations/{id}/cqi/actions?term=&status=` | IQAC, HOD, FACULTY | `require_owned(Regulation)`; list, optional filters, ordered. |
| `PATCH /cqi/actions/{action_id}` `{diagnosis?, action?, status?}` | IQAC, HOD, FACULTY | `require_owned(CQIAction)`; human edit of prose and/or set `status` to `approved`/`rejected` (only these two settable here — `effective`/`ineffective` are Close-the-loop, rejected as input this slice); on status change record `approved_by` = current user. |

All queries via `scoped(...)`; cross-tenant/unknown → 404. `main.py` includes the router.

---

## 8. Frontend (`app/regulations/[id]/cqi/page.tsx`)

- A **CQI review** page: a term input + "Run gap analysis" button → posts `run`, then lists drafted `CQIAction`s grouped by outcome.
- Pure `components/CQIActionCard.tsx`: shows `target_code`, observed-vs-target level, editable `diagnosis`/`action` textareas, and **Approve** / **Reject** buttons (PATCH). Status badge.
- `lib/api.ts`: `runCqi(regId, term)`, `listCqiActions(regId, params)`, `patchCqiAction(id, body)`.
- Vitest render test for `CQIActionCard` (draft with editable fields + a decided/badge state).

---

## 9. Testing (parent §9)

- **Engine:** `co_breakdown` unit tests — golden + edges (single question, all-cleared → high clearing, empty).
- **LLM client:** failover with a **stubbed httpx transport** — provider A fails → B succeeds (assert returned provider); no keys → `NoProviderConfigured`. **No live calls.**
- **Agent service:** `run_cqi` over a **seeded below-target scenario** with a **mock client** — asserts a `draft` `CQIAction` for the below-target CO with the mocked prose + `provider` recorded; **re-run does not clobber** an `approved` action; **no gaps → no actions**.
- **API:** run (mock client via dependency override), list (+filters), patch/approve (records `approved_by`), **cross-tenant 404**, role gates.
- **Live smoke (controller, Groq key):** one real `run` end-to-end against a seeded below-target scenario → a real `CQIAction` draft with sensible prose and `provider="groq"`.
- **Frontend:** Vitest `CQIActionCard` render test.
- Finish-line: `mypy`, `ruff`, `tsc --noEmit`, `eslint`, no secrets (keys via env only, never committed).

---

## 10. Deferred (documented, not gaps)

- **Close-the-loop / effectiveness** (mark prior action effective/ineffective next cycle) + the `COAttainment`/`POAttainment` **snapshot tables** — need ≥2 cycles of data; `CQIStatus` already carries `effective`/`ineffective`.
- **Term-scoped attainment** — agent uses current attainment; `term` is a label.
- **Other AI agents** (CO-generator / mapping-suggester / question-tagger) — parent phase 2.
- **Re-open an approved action** — no un-approve flow this slice.

---

## 11. Architecture module fit (parent §7.2)

`agent` — the CQI loop, LLM failover client, structured drafting — is the module parent §7.2 named. It depends on `engine` (pure) + `services/attainment` (Plan 4) for evidence, and on new `models`/`schemas`/`routers` for persistence and the human-approval boundary. No change to `engine`'s purity contract (the added `co_breakdown` is pure).
