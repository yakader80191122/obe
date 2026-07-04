from app.imports.excel import build_template, parse_marks


def _sample():
    questions = [(101, "1", 5.0), (102, "2", 10.0)]
    students = [(1, "22CS001", "Asha"), (2, "22CS002", "Ravi")]
    return questions, students


def test_build_template_is_openable_and_has_headers():
    import io
    from openpyxl import load_workbook
    questions, students = _sample()
    data = build_template("CT1", questions, students)
    wb = load_workbook(io.BytesIO(data))
    ws = wb.active
    # first three header cells + one column per question
    header = [c.value for c in ws[1]]
    assert header[:3] == ["student_id", "roll_no", "name"]
    assert "1" in header and "2" in header


def test_parse_round_trip_reads_filled_marks():
    import io
    from openpyxl import load_workbook
    questions, students = _sample()
    data = build_template("CT1", questions, students)
    wb = load_workbook(io.BytesIO(data))
    ws = wb.active
    # data rows start after the two header rows; fill marks for the two students
    # column order: student_id, roll_no, name, q"1", q"2"
    ws.cell(row=3, column=4, value=4)    # student 1, question "1"
    ws.cell(row=3, column=5, value=9)    # student 1, question "2"
    ws.cell(row=4, column=4, value=5)    # student 2, question "1"
    out = io.BytesIO()
    wb.save(out)
    rows, errors = parse_marks(out.getvalue(),
                               question_ids_by_number={"1": 101, "2": 102},
                               enrolled_student_ids={1, 2})
    assert errors == []
    assert (101, 1, 4.0) in rows and (102, 1, 9.0) in rows and (101, 2, 5.0) in rows
    # student 2 question "2" was blank → not emitted
    assert all(not (qid == 102 and sid == 2) for qid, sid, _ in rows)


def test_parse_reports_unknown_student_and_bad_cell():
    import io
    from openpyxl import load_workbook
    questions, students = _sample()
    data = build_template("CT1", questions, students)
    wb = load_workbook(io.BytesIO(data))
    ws = wb.active
    ws.cell(row=3, column=1, value=999)      # unknown student_id
    ws.cell(row=3, column=4, value="abc")    # non-numeric
    out = io.BytesIO()
    wb.save(out)
    rows, errors = parse_marks(out.getvalue(),
                               question_ids_by_number={"1": 101, "2": 102},
                               enrolled_student_ids={1, 2})
    assert len(errors) >= 1
