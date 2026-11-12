async def test_super_admin_can_create_and_list_colleges(client, seed):
    await client.post("/auth/login", json={"email": seed["admin"], "password": "pw"})
    resp = await client.post("/colleges", json={"name": "Gamma", "code": "GAMMA"})
    assert resp.status_code == 201, resp.text
    assert resp.json()["code"] == "GAMMA"
    listing = await client.get("/colleges")
    codes = {c["code"] for c in listing.json()}
    assert {"ALPHA", "BETA", "GAMMA"} <= codes


async def test_non_super_admin_cannot_create_college(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    resp = await client.post("/colleges", json={"name": "X", "code": "X"})
    assert resp.status_code == 403


async def test_super_admin_bootstrap_and_reset_admin_password(client, seed):
    # Log in as Super Admin
    await client.post("/auth/login", json={"email": seed["admin"], "password": "pw"})

    # Create a college
    resp = await client.post("/colleges", json={"name": "Delta", "code": "DELTA"})
    col_id = resp.json()["id"]

    # Bootstrap the first admin
    bootstrap_resp = await client.post(f"/colleges/{col_id}/admin", json={
        "email": "iqac@delta.edu",
        "password": "initial_password"
    })
    assert bootstrap_resp.status_code == 201

    # Verify that we can log in with initial password
    login_resp1 = await client.post("/auth/login", json={
        "email": "iqac@delta.edu",
        "password": "initial_password"
    })
    assert login_resp1.status_code == 200

    # Log back in as Super Admin to reset the password
    await client.post("/auth/login", json={"email": seed["admin"], "password": "pw"})

    # Reset the password of the existing admin
    reset_resp = await client.post(f"/colleges/{col_id}/admin", json={
        "email": "iqac@delta.edu",
        "password": "new_password"
    })
    assert reset_resp.status_code == 201

    # Verify that log in with initial password fails now
    login_fail = await client.post("/auth/login", json={
        "email": "iqac@delta.edu",
        "password": "initial_password"
    })
    assert login_fail.status_code == 401

    # Verify that log in with new password succeeds
    login_success = await client.post("/auth/login", json={
        "email": "iqac@delta.edu",
        "password": "new_password"
    })
    assert login_success.status_code == 200


async def test_super_admin_cannot_bootstrap_existing_email_cross_tenant(client, seed):
    # Log in as Super Admin
    await client.post("/auth/login", json={"email": seed["admin"], "password": "pw"})

    # Create two colleges
    resp1 = await client.post("/colleges", json={"name": "Epsilon1", "code": "EPS1"})
    col1_id = resp1.json()["id"]

    resp2 = await client.post("/colleges", json={"name": "Epsilon2", "code": "EPS2"})
    col2_id = resp2.json()["id"]

    # Bootstrap admin for college 1
    await client.post(f"/colleges/{col1_id}/admin", json={
        "email": "iqac@epsilon.edu",
        "password": "password"
    })

    # Try bootstrapping same admin email for college 2 (should fail)
    fail_resp = await client.post(f"/colleges/{col2_id}/admin", json={
        "email": "iqac@epsilon.edu",
        "password": "password"
    })
    assert fail_resp.status_code == 409


async def test_college_supports_long_base64_logo_url(client, seed):
    await client.post("/auth/login", json={"email": seed["iqac1"], "password": "pw"})
    long_logo = "data:image/png;base64," + ("A" * 2000)
    r = await client.patch(
        f"/colleges/{seed['c1']}",
        json={"logo_url": long_logo, "primary_color": "#6366f1"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["logo_url"] == long_logo

