"""Tests for Phase 10 (Module #9): Library Management & Operations."""
from datetime import date, timedelta
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_library_school_vs_college_policy_and_catalog_barcodes(client, seed):
    await login(client, seed["iqac1"])

    # Default ENGINEERING_TECH policy -> 4 books, 14 days, 2.0/day
    r_pol1 = await client.get("/library/policy")
    assert r_pol1.status_code == 200
    assert r_pol1.json()["student_max_books"] == 4
    assert r_pol1.json()["student_loan_days"] == 14

    # Beta tenant configured as SCHOOL_K12 by Super Admin gets 2 books, 7 days, 1.0/day
    await login(client, seed["admin"])
    await client.put(f"/colleges/{seed['c2']}/config", json={"institution_type": "SCHOOL_K12", "apply_preset_defaults": True})
    await login(client, seed["iqac2"])
    r_pol2 = await client.get("/library/policy")
    assert r_pol2.status_code == 200
    assert r_pol2.json()["student_max_books"] == 2
    assert r_pol2.json()["student_loan_days"] == 7

    # Create a catalog book with 3 auto-generated accession copies + a Reference-only title
    r_book = await client.post("/library/titles", json={
        "isbn": "978-0-13-110362-7",
        "title": "Introduction to Algorithms",
        "author": "Cormen",
        "category": "TEXTBOOK",
        "department_or_subject": "CSE",
        "initial_copies": 3,
        "accession_prefix": "LIB",
        "shelf_location": "Rack A1",
    })
    assert r_book.status_code == 201, r_book.text
    book_data = r_book.json()
    assert book_data["total_copies"] == 3
    assert book_data["available_copies"] == 3
    assert len({c["accession_no"] for c in book_data["copies"]}) == 3

    # Add 2 more copies cleanly
    r_more = await client.post(f"/library/titles/{book_data['id']}/copies", json={"count": 2, "accession_prefix": "LIB"})
    assert r_more.status_code == 201 and len(r_more.json()) == 2


@pytest.mark.asyncio
async def test_circulation_issue_return_overdue_fines_and_quotas(client, seed, reg1):
    await login(client, seed["iqac1"])

    # Create a student & update policy to max 1 book per student to test quota easily
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26LIB01", "name": "Reader One"})).json()["id"]
    await client.put("/library/policy", json={
        "student_max_books": 1, "student_loan_days": 10,
        "faculty_max_books": 5, "faculty_loan_days": 30,
        "daily_fine_amount": 5.0, "allow_reservations": True,
    })

    # Regular textbook (2 copies) + Reference-only book (1 copy)
    b1 = (await client.post("/library/titles", json={
        "title": "Database Internals", "author": "Alex Petrov",
        "category": "TEXTBOOK", "initial_copies": 2, "accession_prefix": "CS",
    })).json()
    b_ref = (await client.post("/library/titles", json={
        "title": "IEEE Standards Handbook", "author": "IEEE",
        "category": "REFERENCE", "is_reference_only": True, "initial_copies": 1, "accession_prefix": "REF",
    })).json()

    acc1 = b1["copies"][0]["accession_no"]
    acc2 = b1["copies"][1]["accession_no"]
    acc_ref = b_ref["copies"][0]["accession_no"]

    # 1. Reference-only checkout must fail 422
    r_ref = await client.post("/library/circulation/issue", json={
        "accession_no": acc_ref, "borrower_type": "STUDENT", "student_id": st1,
    })
    assert r_ref.status_code == 422 and "Reference-Only" in r_ref.json()["detail"]

    # 2. Issue copy 1 dated 15 days ago (due date was 5 days ago)
    past_issue = (date.today() - timedelta(days=15)).isoformat()
    r_iss = await client.post("/library/circulation/issue", json={
        "accession_no": acc1, "borrower_type": "STUDENT", "student_id": st1, "issue_date": past_issue,
    })
    assert r_iss.status_code == 201, r_iss.text
    circ_id = r_iss.json()["id"]
    assert r_iss.json()["is_overdue"] is True

    # 3. Duplicate checkout of already-issued copy must return 409
    assert (await client.post("/library/circulation/issue", json={
        "accession_no": acc1, "borrower_type": "STUDENT", "student_id": st1,
    })).status_code == 409

    # 4. Student quota (1 book) exceeded on second book -> 422
    r_quota = await client.post("/library/circulation/issue", json={
        "accession_no": acc2, "borrower_type": "STUDENT", "student_id": st1,
    })
    assert r_quota.status_code == 422 and "quota reached" in r_quota.json()["detail"]

    # 5. Return book today -> overdue 5 days * 5.0/day = 25.0 fine
    r_ret = await client.post(f"/library/circulation/{circ_id}/return", json={"fine_paid": False, "condition": "GOOD"})
    assert r_ret.status_code == 200
    assert r_ret.json()["status"] == "RETURNED"
    assert r_ret.json()["fine_amount"] == 25.0
    assert r_ret.json()["fine_paid"] is False

    # Mark fine paid
    r_paid = await client.patch(f"/library/circulation/{circ_id}/pay-fine")
    assert r_paid.status_code == 200 and r_paid.json()["fine_paid"] is True


@pytest.mark.asyncio
async def test_librarian_rbac_reservations_and_student_self_portal(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    lib_role_id = next(r["id"] for r in roles if r["code"] == "LIBRARIAN")
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")

    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26LIB02", "name": "Self Student"})).json()["id"]
    await client.post("/users", json={"email": "librarian@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": lib_role_id})
    await client.post("/users", json={"email": "st.lib@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": stu_role_id, "linked_student_id": st1})

    # Librarian logs in -> allowed on catalog, issue, and analytics; blocked 403 on finance & users!
    await login(client, "librarian@alpha.edu")
    assert (await client.get("/finance/stats")).status_code == 403
    assert (await client.get("/users")).status_code == 403

    book = (await client.post("/library/titles", json={"title": "Clean Architecture", "author": "Robert Martin", "initial_copies": 1, "accession_prefix": "BK"})).json()
    acc = book["copies"][0]["accession_no"]
    circ = (await client.post("/library/circulation/issue", json={"accession_no": acc, "borrower_type": "STUDENT", "student_id": st1})).json()

    # Student logs in -> views own borrowed books and places reservation; blocked from issuing/circulation desk
    await login(client, "st.lib@alpha.edu")
    my_books = (await client.get("/library/my-books")).json()
    assert len(my_books) == 1 and my_books[0]["book_title"] == "Clean Architecture"
    assert (await client.get("/library/circulation")).status_code == 403
    assert (await client.post("/library/circulation/issue", json={"accession_no": acc, "borrower_type": "STUDENT", "student_id": st1})).status_code == 403

    r_res = await client.post("/library/reservations", json={"title_id": book["id"]})
    assert r_res.status_code == 201 and r_res.json()["student_id"] == st1

    # Librarian trying to renew while active reservation exists -> 422!
    await login(client, "librarian@alpha.edu")
    r_ren = await client.post(f"/library/circulation/{circ['id']}/renew")
    assert r_ren.status_code == 422 and "reservation" in r_ren.json()["detail"]


@pytest.mark.asyncio
async def test_library_cross_tenant_isolation(client, seed, reg1):
    await login(client, seed["iqac1"])
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26X1", "name": "Alpha Kid"})).json()["id"]
    book = (await client.post("/library/titles", json={"title": "Alpha Confidential", "author": "A", "initial_copies": 1, "accession_prefix": "ALP"})).json()
    acc = book["copies"][0]["accession_no"]
    circ = (await client.post("/library/circulation/issue", json={"accession_no": acc, "borrower_type": "STUDENT", "student_id": st1})).json()

    await login(client, seed["iqac2"])
    assert len((await client.get("/library/titles")).json()) == 0
    assert (await client.delete(f"/library/titles/{book['id']}")).status_code == 404
    assert (await client.post(f"/library/circulation/{circ['id']}/return", json={})).status_code == 404
    assert (await client.post("/library/circulation/issue", json={"accession_no": acc, "borrower_type": "STUDENT", "student_id": st1})).status_code == 404

