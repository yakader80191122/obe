import io

from openpyxl import load_workbook

from app.reports import (
    CORow, CQIRow, GapRow, OutcomeRow, ReportData, build_attainment_workbook,
)


def _sample() -> ReportData:
    return ReportData(
        college_name="Demo Institute", program_name="B.E. CSE",
        regulation_code="R2021", regulation_year=2021, generated_on="2026-07-05",
        co_rows=[CORow("CS101", "CO1", 3.0, 3.0, 3.0, 2.0, "Met"),
                 CORow("CS101", "CO2", 1.0, 1.0, 1.0, 2.0, "Gap")],
        po_rows=[OutcomeRow("PO1", 3.0, 2.0, "Met"), OutcomeRow("PO3", 1.0, 2.0, "Gap")],
        pso_rows=[OutcomeRow("PSO1", 3.0, 2.0, "Met")],
        gap_rows=[GapRow("CO", "CO2", 1.0, 2.0, 1.0), GapRow("PO", "PO3", 1.0, 2.0, 1.0)],
        cqi_rows=[CQIRow("CO2", "2024-ODD", 1.0, 2.0, "weak K4", "run tutorial",
                         "draft", "groq")],
    )


def test_workbook_has_five_named_sheets_and_key_cells():
    data = _sample()
    wb = load_workbook(io.BytesIO(build_attainment_workbook(data)))
    assert wb.sheetnames == [
        "Summary", "CO Attainment", "PO-PSO Attainment", "Gap Analysis",
        "CQI Action Register",
    ]
    summary = wb["Summary"]
    joined = "\n".join(str(c.value) for row in summary.iter_rows() for c in row)
    assert "Demo Institute" in joined and "R2021" in joined and "2026-07-05" in joined

    co = wb["CO Attainment"]
    assert [c.value for c in co[1]] == [
        "Course", "CO", "Internal", "End-sem", "Attainment", "Target", "Status"]
    row2 = [c.value for c in co[2]]
    assert row2[0] == "CS101" and row2[1] == "CO1" and row2[6] == "Met"

    gaps = wb["Gap Analysis"]
    assert [c.value for c in gaps[1]] == ["Kind", "Code", "Observed", "Target", "Shortfall"]
    assert [c.value for c in gaps[2]][:2] == ["CO", "CO2"]

    reg = wb["CQI Action Register"]
    assert [c.value for c in reg[1]] == [
        "Outcome", "Term", "Observed", "Target", "Diagnosis", "Action", "Status", "Provider"]
    assert [c.value for c in reg[2]][0] == "CO2"


def test_none_level_renders_emdash():
    data = ReportData("C", "P", "R", 2021, "2026-07-05",
                      co_rows=[CORow("CS1", "CO9", None, None, None, 2.0, "No data")],
                      po_rows=[], pso_rows=[], gap_rows=[], cqi_rows=[])
    wb = load_workbook(io.BytesIO(build_attainment_workbook(data)))
    row2 = [c.value for c in wb["CO Attainment"][2]]
    assert row2[2] == "—" and row2[4] == "—" and row2[6] == "No data"


def test_empty_regulation_produces_valid_workbook():
    data = ReportData("C", "P", "R", 2021, "2026-07-05", [], [], [], [], [])
    wb = load_workbook(io.BytesIO(build_attainment_workbook(data)))
    assert wb.sheetnames[0] == "Summary"
    assert [c.value for c in wb["CO Attainment"][1]][0] == "Course"  # header still present
