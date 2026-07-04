async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def _po_and_peo(client, reg):
    po = (await client.post(f"/regulations/{reg}/pos",
          json={"code": "PO1", "statement": "x"})).json()
    peo = (await client.post(f"/regulations/{reg}/peos",
           json={"code": "PEO1", "statement": "y"})).json()
    return po["id"], peo["id"]


async def test_map_po_to_peo(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    po_id, peo_id = await _po_and_peo(client, reg)
    r = await client.post(f"/regulations/{reg}/po-peo-map",
                          json={"po_id": po_id, "peo_id": peo_id})
    assert r.status_code == 201, r.text
    listing = await client.get(f"/regulations/{reg}/po-peo-map")
    assert listing.json()[0]["po_id"] == po_id


async def test_duplicate_map_conflicts(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    po_id, peo_id = await _po_and_peo(client, reg)
    body = {"po_id": po_id, "peo_id": peo_id}
    assert (await client.post(f"/regulations/{reg}/po-peo-map", json=body)).status_code == 201
    assert (await client.post(f"/regulations/{reg}/po-peo-map", json=body)).status_code == 409


async def test_cannot_map_po_from_other_regulation(client, seed, reg1):
    # A PO that does not belong to reg1 must be rejected as 404.
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    _, peo_id = await _po_and_peo(client, reg)
    r = await client.post(f"/regulations/{reg}/po-peo-map",
                          json={"po_id": 99999, "peo_id": peo_id})
    assert r.status_code == 404


async def test_mismatch_branch_same_tenant_other_regulation(client, seed, reg1):
    # A PO owned by the same tenant but living under a DIFFERENT regulation must
    # be rejected by the regulation-consistency guard (not by require_owned).
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    _, peo_id = await _po_and_peo(client, reg)  # PEO under reg1
    reg2 = (await client.post("/org/regulations",
            json={"program_id": reg1["program"], "code": "RCS2025", "year": 2025})).json()["id"]
    po_reg2 = (await client.post(f"/regulations/{reg2}/pos",
               json={"code": "PO1", "statement": "x"})).json()["id"]
    # po_reg2 is owned by the tenant (passes require_owned) but reg2 != reg1.
    r = await client.post(f"/regulations/{reg}/po-peo-map",
                          json={"po_id": po_reg2, "peo_id": peo_id})
    assert r.status_code == 404
