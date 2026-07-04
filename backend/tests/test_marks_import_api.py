import io

from openpyxl import load_workbook


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _setup(client, reg, course_id, co_id):
    sid = (await client.post(f"/regulations/{reg}/students",
           json={"roll_no": "22CS001", "name": "Asha"})).json()["id"]
    await client.post(f"/courses/{course_id}/enrollments",
                      json={"student_id": sid, "term": "2024-ODD"})
    aid = (await client.post(f"/courses/{course_id}/assessments",
           json={"kind": "internal_test", "name": "CT1", "term": "2024-ODD"})).json()["id"]
    qid = (await client.post(f"/assessments/{aid}/questions",
           json={"co_id": co_id, "number": "1", "max_marks": 5, "bloom": "k3"})).json()["id"]
    return sid, aid, qid


async def test_template_downloads_xlsx(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    r = await client.get(f"/assessments/{aid}/marks/template")
    assert r.status_code == 200
    assert "spreadsheetml" in r.headers["content-type"]
    wb = load_workbook(io.BytesIO(r.content))
    assert [c.value for c in wb.active[1]][:3] == ["student_id", "roll_no", "name"]


async def test_import_round_trip(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    # download template, fill student 1 question "1" = 4, re-upload
    tmpl = (await client.get(f"/assessments/{aid}/marks/template")).content
    wb = load_workbook(io.BytesIO(tmpl))
    ws = wb.active
    ws.cell(row=3, column=4, value=4)
    out = io.BytesIO()
    wb.save(out)
    files = {"file": ("marks.xlsx", out.getvalue(),
                      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = await client.post(f"/assessments/{aid}/marks/import", files=files)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["upserted"] == 1 and body["errors"] == []
    grid = (await client.get(f"/assessments/{aid}/marks")).json()
    assert grid["marks"] == [{"question_id": qid, "student_id": sid, "marks": 4}]


async def test_import_reports_over_max_and_skips_it(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    tmpl = (await client.get(f"/assessments/{aid}/marks/template")).content
    wb = load_workbook(io.BytesIO(tmpl))
    wb.active.cell(row=3, column=4, value=99)   # over max 5
    out = io.BytesIO()
    wb.save(out)
    files = {"file": ("marks.xlsx", out.getvalue(),
                      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = await client.post(f"/assessments/{aid}/marks/import", files=files)
    assert r.status_code == 200
    assert r.json()["upserted"] == 0 and len(r.json()["errors"]) == 1


async def test_import_rejects_malformed_file(client, seed, reg1, course1):
    await _login(client, seed["iqac1"])
    sid, aid, qid = await _setup(client, reg1["regulation"], course1["course"], course1["co"])
    files = {"file": ("marks.xlsx", b"this is not a real xlsx file",
                      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = await client.post(f"/assessments/{aid}/marks/import", files=files)
    assert r.status_code == 422
