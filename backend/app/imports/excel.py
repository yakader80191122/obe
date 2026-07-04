"""Pure Excel helpers for the marks import round-trip. No DB, no FastAPI.

Template layout:
  row 1: student_id | roll_no | name | <q.number> ...
  row 2: (blank)    | (blank) | max: | <q.max_marks> ...
  row 3+: one row per student; question cells filled by faculty.
The student_id column (col 1) makes parsing id-safe regardless of row order.
"""
import io

from openpyxl import Workbook, load_workbook

_FIXED = ("student_id", "roll_no", "name")


def build_template(assessment_name, questions, students) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = (assessment_name or "marks")[:31]
    numbers = [num for (_qid, num, _mx) in questions]
    ws.append([*_FIXED, *numbers])
    ws.append(["", "", "max:", *[mx for (_qid, _num, mx) in questions]])
    for sid, roll, name in students:
        ws.append([sid, roll, name, *[None] * len(questions)])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def parse_marks(data, question_ids_by_number, enrolled_student_ids):
    wb = load_workbook(io.BytesIO(data), data_only=True)
    ws = wb.active
    header = [c.value for c in ws[1]]
    # map spreadsheet column index -> question_id, for columns after the fixed three
    col_to_qid: dict[int, int] = {}
    for idx, label in enumerate(header):
        if idx < len(_FIXED):
            continue
        qid = question_ids_by_number.get(str(label)) if label is not None else None
        if qid is not None:
            col_to_qid[idx] = qid
    rows: list[tuple[int, int, float]] = []
    errors: list[str] = []
    for r in range(3, ws.max_row + 1):
        cells = [c.value for c in ws[r]]
        if not cells or cells[0] in (None, ""):
            continue
        try:
            sid = int(cells[0])
        except (TypeError, ValueError):
            errors.append(f"Row {r}: invalid student_id {cells[0]!r}")
            continue
        if sid not in enrolled_student_ids:
            errors.append(f"Row {r}: student {sid} is not enrolled")
            continue
        for idx, qid in col_to_qid.items():
            if idx >= len(cells):
                continue
            val = cells[idx]
            if val is None or val == "":
                continue
            try:
                marks = float(val)
            except (TypeError, ValueError):
                errors.append(f"Row {r}, question {header[idx]}: '{val}' is not a number")
                continue
            if marks < 0:
                errors.append(f"Row {r}, question {header[idx]}: negative marks")
                continue
            rows.append((qid, sid, marks))
    return rows, errors
