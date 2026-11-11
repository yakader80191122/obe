import pytest
from app.models import Student


async def _login(client, email):
    r = await client.post("/auth/login", json={"email": email, "password": "pw"})
    assert r.status_code == 200, r.text


@pytest.mark.asyncio
async def test_fee_structure_and_payment_flow(client, seed, reg1, session_factory):
    await _login(client, seed["iqac1"])
    prog_id = reg1["program"]

    # 1. Create Fee Structure for Program
    struct_body = {
        "program_id": prog_id,
        "academic_year": "2026-2027",
        "quota": "Merit",
        "items": [
            {"head_name": "Tuition Fee", "amount": 50000.0},
            {"head_name": "Special Lab Fee", "amount": 10000.0},
            {"head_name": "Examination Fee", "amount": 5000.0},
        ],
    }
    r_struct = await client.post("/finance/structures", json=struct_body)
    assert r_struct.status_code == 201, r_struct.text
    assert r_struct.json()["total_amount"] == 65000.0

    # 2. Create Student in reg1
    async with session_factory() as s:
        st = Student(regulation_id=reg1["regulation"], roll_no="24FIN01", name="Finance Student", tenant_id=seed["c1"])
        s.add(st)
        await s.commit()
        st_id = st.id

    # 3. Collect Partial Payment of 40,000
    pay1 = {
        "student_id": st_id,
        "amount": 40000.0,
        "payment_mode": "UPI",
        "transaction_ref": "UPI-TXN-12345",
        "notes": "First Installment",
        "academic_year": "2026-2027",
    }
    r_pay1 = await client.post("/finance/payments", json=pay1)
    assert r_pay1.status_code == 201, r_pay1.text
    res1 = r_pay1.json()
    receipt_no_1 = res1["receipt_no"]
    assert res1["ledger_balance"] == 25000.0
    assert res1["ledger_status"] == "PARTIAL"

    # 4. View Receipt Details
    r_rec = await client.get(f"/finance/receipts/{receipt_no_1}")
    assert r_rec.status_code == 200
    rec_data = r_rec.json()
    assert rec_data["receipt_no"] == receipt_no_1
    assert rec_data["amount_paid"] == 40000.0
    assert rec_data["student"]["roll_no"] == "24FIN01"
    assert rec_data["college"]["name"] is not None

    # 5. Collect Second Installment of 25,000 (Full Clearance)
    pay2 = {
        "student_id": st_id,
        "amount": 25000.0,
        "payment_mode": "CARD",
        "transaction_ref": "CARD-REF-9988",
        "notes": "Final Clearance",
        "academic_year": "2026-2027",
    }
    r_pay2 = await client.post("/finance/payments", json=pay2)
    assert r_pay2.status_code == 201
    res2 = r_pay2.json()
    assert res2["ledger_balance"] == 0.0
    assert res2["ledger_status"] == "PAID"

    # 6. Check Ledger & Stats
    r_stats = await client.get("/finance/stats?academic_year=2026-2027")
    assert r_stats.status_code == 200
    stats = r_stats.json()
    assert stats["total_collected"] >= 65000.0
    assert stats["students_paid"] >= 1


@pytest.mark.asyncio
async def test_finance_cross_tenant_isolation(client, seed, reg1, session_factory):
    # Tenant 1 creates student
    async with session_factory() as s:
        st = Student(regulation_id=reg1["regulation"], roll_no="24ISOL01", name="Isolation Student", tenant_id=seed["c1"])
        s.add(st)
        await s.commit()
        st_id = st.id

    # Tenant 2 tries to collect fee for Tenant 1's student
    await _login(client, seed["iqac2"])
    bad_pay = {
        "student_id": st_id,
        "amount": 10000.0,
        "payment_mode": "CASH",
    }
    r = await client.post("/finance/payments", json=bad_pay)
    assert r.status_code == 404
