async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _course_co_po(client, reg):
    cid = (await client.post(f"/regulations/{reg}/courses", json={
        "code": "CS101", "title": "x", "credits": 4,
        "part": "part_iii", "semester": 1})).json()["id"]
    co = (await client.post(f"/courses/{cid}/cos",
          json={"code": "CO1", "statement": "x", "bloom": "k3"})).json()["id"]
    po = (await client.post(f"/regulations/{reg}/pos",
          json={"code": "PO1", "statement": "x"})).json()["id"]
    return cid, co, po


async def test_upsert_and_list_co_po(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, po = await _course_co_po(client, reg)
    r = await client.post(f"/courses/{cid}/co-po-map",
                          json={"co_id": co, "po_id": po, "weight": 2})
    assert r.status_code == 201, r.text
    # upsert again with a new weight -> same row, updated
    r2 = await client.post(f"/courses/{cid}/co-po-map",
                           json={"co_id": co, "po_id": po, "weight": 3})
    assert r2.status_code == 200, r2.text
    listing = (await client.get(f"/courses/{cid}/co-po-map")).json()
    assert len(listing) == 1 and listing[0]["weight"] == 3


async def test_weight_out_of_range_rejected(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, po = await _course_co_po(client, reg)
    r = await client.post(f"/courses/{cid}/co-po-map",
                          json={"co_id": co, "po_id": po, "weight": 4})
    assert r.status_code == 422


async def test_co_from_other_course_rejected(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, po = await _course_co_po(client, reg)
    other = (await client.post(f"/regulations/{reg}/courses", json={
        "code": "CS102", "title": "x", "credits": 3,
        "part": "part_iii", "semester": 1})).json()["id"]
    # co belongs to cid, not to `other` -> 404
    r = await client.post(f"/courses/{other}/co-po-map",
                          json={"co_id": co, "po_id": po, "weight": 1})
    assert r.status_code == 404


async def test_po_from_other_regulation_rejected(client, seed, reg1):
    # PO owned by the same tenant but under a different regulation -> 404.
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, _ = await _course_co_po(client, reg)
    reg2 = (await client.post("/org/regulations",
            json={"program_id": reg1["program"], "code": "RCS2025", "year": 2025})).json()["id"]
    po_reg2 = (await client.post(f"/regulations/{reg2}/pos",
               json={"code": "PO1", "statement": "x"})).json()["id"]
    r = await client.post(f"/courses/{cid}/co-po-map",
                          json={"co_id": co, "po_id": po_reg2, "weight": 1})
    assert r.status_code == 404


async def test_delete_cell(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, po = await _course_co_po(client, reg)
    await client.post(f"/courses/{cid}/co-po-map",
                      json={"co_id": co, "po_id": po, "weight": 2})
    d = await client.delete(f"/courses/{cid}/co-po-map/{co}/{po}")
    assert d.status_code == 204
    assert (await client.get(f"/courses/{cid}/co-po-map")).json() == []


async def test_delete_absent_cell_404(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, po = await _course_co_po(client, reg)
    # No mapping created -> delete must 404, not 204.
    d = await client.delete(f"/courses/{cid}/co-po-map/{co}/{po}")
    assert d.status_code == 404


async def test_delete_via_wrong_course_rejected(client, seed, reg1):
    # A mapping under course A must not be deletable by naming a different
    # (owned) course B in the path.
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, po = await _course_co_po(client, reg)
    await client.post(f"/courses/{cid}/co-po-map",
                      json={"co_id": co, "po_id": po, "weight": 2})
    other = (await client.post(f"/regulations/{reg}/courses", json={
        "code": "CS102", "title": "x", "credits": 3,
        "part": "part_iii", "semester": 1})).json()["id"]
    d = await client.delete(f"/courses/{other}/co-po-map/{co}/{po}")
    assert d.status_code == 404
    # The mapping under the real course must still exist.
    assert len((await client.get(f"/courses/{cid}/co-po-map")).json()) == 1


async def test_co_pso_map(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, _ = await _course_co_po(client, reg)
    pso = (await client.post(f"/regulations/{reg}/psos",
           json={"code": "PSO1", "statement": "x"})).json()["id"]
    r = await client.post(f"/courses/{cid}/co-pso-map",
                          json={"co_id": co, "pso_id": pso, "weight": 2})
    assert r.status_code == 201, r.text
    assert (await client.get(f"/courses/{cid}/co-pso-map")).json()[0]["weight"] == 2
    # delete it -> 204, list empty
    d = await client.delete(f"/courses/{cid}/co-pso-map/{co}/{pso}")
    assert d.status_code == 204
    assert (await client.get(f"/courses/{cid}/co-pso-map")).json() == []


async def test_pso_from_other_regulation_rejected(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    cid, co, _ = await _course_co_po(client, reg)
    reg2 = (await client.post("/org/regulations",
            json={"program_id": reg1["program"], "code": "RCS2025", "year": 2025})).json()["id"]
    pso_reg2 = (await client.post(f"/regulations/{reg2}/psos",
                json={"code": "PSO1", "statement": "x"})).json()["id"]
    r = await client.post(f"/courses/{cid}/co-pso-map",
                          json={"co_id": co, "pso_id": pso_reg2, "weight": 1})
    assert r.status_code == 404
