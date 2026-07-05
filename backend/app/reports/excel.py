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
    for r in data.co_rows:
        co.append([r.course_code, r.co_code, _fmt(r.internal_level),
                   _fmt(r.external_level), _fmt(r.level), r.target_level, r.status])

    ps = wb.create_sheet("PO-PSO Attainment")
    ps.append(["Code", "Type", "Attainment", "Target", "Status"])
    for r in data.po_rows:
        ps.append([r.code, "PO", _fmt(r.level), r.target_level, r.status])
    for r in data.pso_rows:
        ps.append([r.code, "PSO", _fmt(r.level), r.target_level, r.status])

    gp = wb.create_sheet("Gap Analysis")
    gp.append(["Kind", "Code", "Observed", "Target", "Shortfall"])
    for r in data.gap_rows:
        gp.append([r.kind, r.code, _fmt(r.observed_level), r.target_level,
                   _fmt(r.shortfall)])

    reg = wb.create_sheet("CQI Action Register")
    reg.append(["Outcome", "Term", "Observed", "Target", "Diagnosis", "Action",
                "Status", "Provider"])
    for r in data.cqi_rows:
        reg.append([r.target_code, r.term, _fmt(r.observed_level), r.target_level,
                    r.diagnosis, r.action, r.status, r.provider or ""])

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
