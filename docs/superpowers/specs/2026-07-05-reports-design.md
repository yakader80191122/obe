# Reports — Design Spec (Plan 6)

**Date:** 2026-07-05
**Status:** Approved (brainstorming) → ready for implementation planning
**Parent spec:** `docs/superpowers/specs/2026-07-02-obe-platform-mvp-design.md` §7.2 (`reports` module), §8 step 8
**Consumes:** Plan 4 attainment service (`app/services/attainment.py`), Plan 5 `CQIAction` — both merged to `main`.

---

## 1. Summary

The **Reports** module produces the NAAC-ready evidence bundle: a **downloadable multi-sheet Excel workbook per regulation** covering CO/PO/PSO attainment, gap analysis, and the CQI action register. This is the last piece of the MVP direct-attainment loop (marks → attainment → gaps → CQI → **report**). Attainment is **computed on demand** (reusing the Plan 4 service) — no new persisted tables. Excel only this slice; PDF is deferred.

---

## 2. Key decisions (locked in brainstorming)

| Decision | Choice | Why |
|---|---|---|
| **Format** | **Excel (.xlsx) only** | openpyxl is already a dependency; pure/testable (no headless browser); what IQAC coordinators actually manipulate. PDF deferred. |
| **Data source** | **Compute on-demand** | Reuse Plan 4 `compute_course_co`/`compute_po` + read `CQIAction`. No `COAttainment`/`POAttainment` snapshot tables (still deferred). |
| **Granularity** | **One multi-sheet workbook per regulation** | The natural NAAC evidence bundle for a cohort. Per-course standalone workbooks deferred. |
| **Builder** | **Pure openpyxl builder** (`app/reports/excel.py`), zero DB | Mirrors the existing pure `app/imports/excel.py`; unit-tested by build→re-parse round-trip. |

---

## 3. Architecture (spec §7.2 `reports` module)

- **`app/reports/excel.py`** — pure, zero-I/O: `build_attainment_workbook(data: ReportData) -> bytes`. Uses openpyxl into an in-memory `BytesIO`. No DB session, no clock (the generated-date is passed in via `ReportData`). Unit-tested standalone.
- **`app/reports/__init__.py`** — exports the builder + the `ReportData` dataclasses.
- **`app/services/reports.py`** — `gather_report_data(session, tenant_id, regulation_id, generated_on: str) -> ReportData`: assembles regulation identity + per-course CO attainment (`compute_course_co`) + PO/PSO rollup (`compute_po`) + gaps (`level < target_level`) + the CQI register (`CQIAction` rows), all **tenant-scoped**.
- **`app/routers/reports.py`** — `GET /regulations/{regulation_id}/reports/attainment.xlsx` → `StreamingResponse` (media type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) with `Content-Disposition: attachment; filename="..."`. `require_owned(Regulation)` first (→404); roles IQAC/HOD/FACULTY. Router passes `generated_on` (server date as an ISO string) into the service so the pure builder stays clockless.
- **`main.py`** — include the reports router.

### `ReportData` shape (plain frozen dataclasses)
```
ReportData(
  college_name: str, program_name: str, regulation_code: str, regulation_year: int,
  generated_on: str,
  co_rows: list[CORow],       # course_code, co_code, internal_level, external_level, level, target_level, status
  po_rows: list[OutcomeRow],  # code, level, target_level, status   (POs)
  pso_rows: list[OutcomeRow], # code, level, target_level, status   (PSOs)
  gap_rows: list[GapRow],     # kind, code, observed_level, target_level, shortfall
  cqi_rows: list[CQIRow],     # target_code, term, observed_level, target_level, diagnosis, action, status, provider
)
```
`status` = "Met" when `level >= target_level`, "Gap" when below, "No data" when `level is None`.

---

## 4. Workbook sheets

1. **Summary** — college / program / regulation code+year / generated-on; counts (courses, COs, below-target outcomes, CQI actions). A titled header block for NAAC presentation.
2. **CO Attainment** — course code · CO code · Internal · End-sem · Attainment · Target · Status.
3. **PO / PSO Attainment** — code · Attainment · Target · Status (POs then PSOs, or two labelled blocks).
4. **Gap Analysis** — every below-target CO/PO/PSO: kind · code · Observed · Target · Shortfall.
5. **CQI Action Register** — target code · term · Observed · Target · Diagnosis · Action · Status · Provider (the accreditation audit trail).

Levels render to 2 decimals; `None` renders as "—".

---

## 5. Testing (parent §9)

- **Pure builder** (`test_reports_excel.py`): build from a fixture `ReportData` → re-open the bytes with openpyxl → assert the 5 sheet names, each sheet's header row, and representative cells (a CO row, a Gap row, a CQI-register row). Edge: empty regulation (no courses/COs/actions) → a valid workbook with header-only data sheets (no crash).
- **Service** (`test_reports_service.py`): `gather_report_data` over the seeded demo → asserts CO2 and PO3 appear in `gap_rows` (below target), a `co_row` for CO1 exists with the right levels, and the seeded `CQIAction` is in `cqi_rows`.
- **API** (`test_reports_api.py`): `GET .../reports/attainment.xlsx` → 200; body starts with the ZIP/`PK` magic bytes; `Content-Disposition` filename present; correct media type. **Cross-tenant → 404**. Role gate (IQAC/HOD/FACULTY allowed; a tenant-2 user → 404).
- **Frontend**: the regulation page shows a "Download attainment report" link whose href is the report endpoint (Vitest render assertion).
- Finish-line: `mypy`, `ruff`, `tsc --noEmit`, `eslint`, live golden path (download the demo workbook, open it, confirm the 5 sheets + gap rows).

---

## 6. Frontend

A "Download attainment report" link/button on the regulation page (e.g. the outcomes or a regulation landing page), using `api.reportUrl(regId)` → `${BASE}/regulations/${regId}/reports/attainment.xlsx` (a plain anchor `href` with `download`, since it's a file stream, not a `fetch`+JSON call). Thin, matching prior plans; full styling lands in the Plan 8 UI overhaul.

---

## 7. Deferred (documented)

- **PDF export** (NAAC AQAR format) → Plan 13.
- **Historical / cross-cycle trend sheets** → need the deferred `COAttainment`/`POAttainment` snapshot tables.
- **Per-course standalone workbooks**, charts/graphs embedded in the workbook, custom NAAC templates per college.

---

## 8. Module fit

`reports` (parent §7.2) depends on `services/attainment` (Plan 4) + the `CQIAction` model (Plan 5) for data, and a pure `openpyxl` builder for rendering — same shape as the `imports` module (pure builder + thin router). No change to any existing module.
