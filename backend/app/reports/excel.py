"""Pure Excel report builder. No DB, no FastAPI, no clock.

The generated date is passed in as a string so this module is fully
deterministic and unit-testable, mirroring app/imports/excel.py.
"""
import io
from dataclasses import dataclass

from openpyxl import Workbook


@dataclass(frozen=True)
class CORow:
    course_code: str
    co_code: str
    internal_level: float | None
    external_level: float | None
    level: float | None
    target_level: float
    status: str


@dataclass(frozen=True)
class OutcomeRow:
    code: str
    level: float | None
    target_level: float
    status: str


@dataclass(frozen=True)
class GapRow:
    kind: str
    code: str
    observed_level: float | None
    target_level: float
    shortfall: float | None


@dataclass(frozen=True)
class CQIRow:
    target_code: str
    term: str
    observed_level: float
    target_level: float
    diagnosis: str
    action: str
    status: str
    provider: str | None


@dataclass(frozen=True)
class ReportData:
    college_name: str
    program_name: str
    regulation_code: str
    regulation_year: int
    generated_on: str
    co_rows: list[CORow]
    po_rows: list[OutcomeRow]
    pso_rows: list[OutcomeRow]
    gap_rows: list[GapRow]
    cqi_rows: list[CQIRow]


def _fmt(v: float | None) -> object:
    return "—" if v is None else round(v, 2)


def _summary(wb: Workbook, d: ReportData) -> None:
    ws = wb.active
    ws.title = "Summary"
    ws.append(["OBE Attainment Report"])
    ws.append(["College", d.college_name])
    ws.append(["Program", d.program_name])
    ws.append(["Regulation", f"{d.regulation_code} ({d.regulation_year})"])
    ws.append(["Generated", d.generated_on])
    ws.append([])
    ws.append(["Courses", len({r.course_code for r in d.co_rows})])
    ws.append(["Course outcomes", len(d.co_rows)])
    ws.append(["Below-target outcomes", len(d.gap_rows)])
    ws.append(["CQI actions", len(d.cqi_rows)])


def build_attainment_workbook(data: ReportData) -> bytes:
    wb = Workbook()
    _summary(wb, data)

    co = wb.create_sheet("CO Attainment")
    co.append(["Course", "CO", "Internal", "End-sem", "Attainment", "Target", "Status"])
    for co_row in data.co_rows:
        co.append([co_row.course_code, co_row.co_code, _fmt(co_row.internal_level),
                   _fmt(co_row.external_level), _fmt(co_row.level), co_row.target_level,
                   co_row.status])

    ps = wb.create_sheet("PO-PSO Attainment")
    ps.append(["Code", "Type", "Attainment", "Target", "Status"])
    for po_row in data.po_rows:
        ps.append([po_row.code, "PO", _fmt(po_row.level), po_row.target_level, po_row.status])
    for pso_row in data.pso_rows:
        ps.append([pso_row.code, "PSO", _fmt(pso_row.level), pso_row.target_level,
                   pso_row.status])

    gp = wb.create_sheet("Gap Analysis")
    gp.append(["Kind", "Code", "Observed", "Target", "Shortfall"])
    for gap_row in data.gap_rows:
        gp.append([gap_row.kind, gap_row.code, _fmt(gap_row.observed_level),
                   gap_row.target_level, _fmt(gap_row.shortfall)])

    reg = wb.create_sheet("CQI Action Register")
    reg.append(["Outcome", "Term", "Observed", "Target", "Diagnosis", "Action",
                "Status", "Provider"])
    for cqi_row in data.cqi_rows:
        reg.append([cqi_row.target_code, cqi_row.term, _fmt(cqi_row.observed_level),
                    cqi_row.target_level, cqi_row.diagnosis, cqi_row.action,
                    cqi_row.status, cqi_row.provider or ""])

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
