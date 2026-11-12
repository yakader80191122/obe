async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


async def test_create_and_list_po(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    r = await client.post(f"/regulations/{reg}/pos",
                          json={"code": "PO1", "statement": "Apply knowledge"})
    assert r.status_code == 201, r.text
    assert r.json()["code"] == "PO1"
    listing = await client.get(f"/regulations/{reg}/pos")
    assert [p["code"] for p in listing.json()] == ["PO1"]


async def test_peo_and_pso_create(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]
    assert (await client.post(f"/regulations/{reg}/peos",
            json={"code": "PEO1", "statement": "Careers"})).status_code == 201
    assert (await client.post(f"/regulations/{reg}/psos",
            json={"code": "PSO1", "statement": "Domain skill"})).status_code == 201


async def test_other_tenant_cannot_add_to_my_regulation(client, seed, reg1):
    # reg1 belongs to college 1; iqac2 (college 2) must not create under it.
    await _login(client, seed["iqac2"])
    r = await client.post(f"/regulations/{reg1['regulation']}/pos",
                          json={"code": "PO1", "statement": "x"})
    assert r.status_code == 404


async def test_super_admin_has_no_tenant_scope(client, seed, reg1):
    await _login(client, seed["admin"])
    r = await client.get(f"/regulations/{reg1['regulation']}/pos")
    assert r.status_code == 403


async def test_arts_and_commerce_stream_templates(client, seed, reg1):
    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]

    # Create Arts & Commerce regulations so templates can be verified side by side without PO1..PO12 collision.
    r_arts_prog = await client.post(
        "/org/programs",
        json={"department_id": reg1["department"], "name": "B.A. Economics", "level": "UG", "duration_years": 3},
    )
    assert r_arts_prog.status_code == 201, r_arts_prog.text
    r_arts_reg = await client.post(
        "/org/regulations",
        json={"program_id": r_arts_prog.json()["id"], "code": "R2026-ARTS", "year": 2026},
    )
    assert r_arts_reg.status_code == 201, r_arts_reg.text
    arts_reg_id = r_arts_reg.json()["id"]

    r_arts_po = await client.post(
        f"/regulations/{arts_reg_id}/pos/template",
        json={"level": "UG", "stream": "ARTS_SCIENCE"},
    )
    assert r_arts_po.status_code == 201, r_arts_po.text
    assert len(r_arts_po.json()) == 8
    assert "Disciplinary Knowledge" in r_arts_po.json()[0]["statement"]

    r_comm_prog = await client.post(
        "/org/programs",
        json={"department_id": reg1["department"], "name": "B.Com General", "level": "UG", "duration_years": 3},
    )
    assert r_comm_prog.status_code == 201, r_comm_prog.text
    r_comm_reg = await client.post(
        "/org/regulations",
        json={"program_id": r_comm_prog.json()["id"], "code": "R2026-BCOM", "year": 2026},
    )
    assert r_comm_reg.status_code == 201, r_comm_reg.text
    comm_reg_id = r_comm_reg.json()["id"]

    r_comm_po = await client.post(
        f"/regulations/{comm_reg_id}/pos/template",
        json={"level": "UG", "stream": "COMMERCE"},
    )
    assert r_comm_po.status_code == 201, r_comm_po.text
    assert len(r_comm_po.json()) == 8
    assert "Financial Acumen" in r_comm_po.json()[0]["statement"]

    # Default stream remains NBA Engineering 12 POs for backwards compatibility
    r_eng_po = await client.post(f"/regulations/{reg}/pos/template", json={"level": "UG"})
    assert r_eng_po.status_code == 201, r_eng_po.text
    assert len(r_eng_po.json()) == 12


async def test_ai_generate_peos_and_psos(client, seed, reg1, monkeypatch):
    import json
    from app.agent.llm import NoProviderAvailable

    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]

    # When no LLM key is configured, endpoint returns clear 503 instead of 500
    class _EmptyLLM:
        async def complete_json_raw(self, system: str, user: str):
            raise NoProviderAvailable("no key")

    monkeypatch.setattr("app.agent.outcome_generator.get_llm_client", lambda: _EmptyLLM())
    r_503 = await client.post(f"/regulations/{reg}/peos/ai-generate", json={"stream": "ENGINEERING"})
    assert r_503.status_code == 503

    # With a working provider, returns tailored PEO/PSO drafts grounded in Program + Dept context
    captured_prompts: list[str] = []

    class _MockLLM:
        async def complete_json_raw(self, system: str, user: str):
            captured_prompts.append(user)
            if "Programme Educational Objectives" in system:
                return (
                    json.dumps({
                        "items": [
                            {"code": "PEO1", "statement": "Excel in computing systems and analytics.", "rationale": "M1"},
                            {"code": "PEO2", "statement": "Pursue higher research and lifelong learning.", "rationale": "M2"},
                        ]
                    }),
                    "groq",
                )
            if "Programme Outcomes" in system:
                return (
                    json.dumps({
                        "items": [
                            {"code": "PO1", "statement": "Apply computational fundamentals to real problems.", "rationale": "Core"},
                        ]
                    }),
                    "groq",
                )
            return (
                json.dumps({
                    "items": [
                        {"code": "PSO1", "statement": "Architect scalable cloud & database software.", "rationale": "CS Core"},
                    ]
                }),
                "groq",
            )

    monkeypatch.setattr("app.agent.outcome_generator.get_llm_client", lambda: _MockLLM())
    r_peo = await client.post(
        f"/regulations/{reg}/peos/ai-generate",
        json={"stream": "ARTS_SCIENCE", "guidance": "Focus on data ethics"},
    )
    assert r_peo.status_code == 200, r_peo.text
    assert r_peo.json()["provider"] == "groq"
    assert len(r_peo.json()["items"]) == 2
    assert "B.Sc CS" in captured_prompts[0]
    assert "Focus on data ethics" in captured_prompts[0]

    r_po = await client.post(f"/regulations/{reg}/pos/ai-generate", json={"stream": "ARTS_SCIENCE"})
    assert r_po.status_code == 200, r_po.text
    assert r_po.json()["items"][0]["code"] == "PO1"

    r_pso = await client.post(f"/regulations/{reg}/psos/ai-generate", json={"stream": "ARTS_SCIENCE"})
    assert r_pso.status_code == 200, r_pso.text
    assert r_pso.json()["items"][0]["code"] == "PSO1"


async def test_ai_align_po_peo_matrix(client, seed, reg1, monkeypatch):
    import json
    from app.agent.llm import NoProviderAvailable

    await _login(client, seed["iqac1"])
    reg = reg1["regulation"]

    po1 = (await client.post(f"/regulations/{reg}/pos", json={"code": "PO1", "statement": "Accounting & Financial Analysis"})).json()
    peo1 = (await client.post(f"/regulations/{reg}/peos", json={"code": "PEO1", "statement": "Finance & Audit Careers"})).json()
    peo2 = (await client.post(f"/regulations/{reg}/peos", json={"code": "PEO2", "statement": "Higher Studies in Commerce"})).json()

    class _EmptyLLM:
        async def complete_json_raw(self, system: str, user: str):
            raise NoProviderAvailable("no key")

    monkeypatch.setattr("app.agent.outcome_generator.get_llm_client", lambda: _EmptyLLM())
    assert (await client.post(f"/regulations/{reg}/po-peo-map/ai-align")).status_code == 503

    class _MockAlignLLM:
        async def complete_json_raw(self, system: str, user: str):
            assert "PO1" in user and "PEO1" in user
            return json.dumps({"alignments": [{"po_code": "PO1", "peo_codes": ["PEO1", "PEO2"]}]}), "groq"

    monkeypatch.setattr("app.agent.outcome_generator.get_llm_client", lambda: _MockAlignLLM())
    r_align = await client.post(f"/regulations/{reg}/po-peo-map/ai-align")
    assert r_align.status_code == 200, r_align.text
    pairs = {(m["po_id"], m["peo_id"]) for m in r_align.json()}
    assert (po1["id"], peo1["id"]) in pairs
    assert (po1["id"], peo2["id"]) in pairs
