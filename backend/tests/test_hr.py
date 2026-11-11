"""Tests for Phase 11 (Module #10): HR, Staff Profiles, Leave Ledger & Monthly Payroll."""
from datetime import date
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_hr_school_vs_college_presets_and_staff_profiles(client, seed, reg1):
    # Alpha (Engineering/College) gets EL & OD leave types + AGP component
    await login(client, seed["iqac1"])
    r_lt1 = await client.get("/hr/leave-types")
    assert r_lt1.status_code == 200
    codes1 = {item["code"] for item in r_lt1.json()}
    assert {"CL", "ML", "EL", "OD", "LWP"}.issubset(codes1)

    r_comp1 = await client.get("/hr/salary-components")
    assert r_comp1.status_code == 200
    comp_codes1 = {c["code"] for c in r_comp1.json()}
    assert {"DA", "HRA", "AGP", "PF", "PT"}.issubset(comp_codes1)

    # Create College Professor profile linked to a Department
    r_emp1 = await client.post("/hr/employees", json={
        "employee_code": "EMP-101",
        "full_name": "Dr. Kavitha Raman",
        "email": "kavitha@alpha.edu",
        "department_id": reg1["department"],
        "designation": "Professor",
        "cadre_type": "TEACHING",
        "employment_type": "PERMANENT",
        "date_of_joining": "2020-07-01",
        "highest_qualification": "Ph.D (Computer Science)",
        "phd_awarded": True,
        "net_set_qualified": True,
        "pay_scale_code": "7TH_CPC_AL14",
        "pan_number": "ABCDE1234F",
        "bank_name": "State Bank",
        "bank_account_no": "3012991100",
        "ifsc_code": "SBIN0001234",
    })
    assert r_emp1.status_code == 201, r_emp1.text
    assert r_emp1.json()["phd_awarded"] is True
    assert r_emp1.json()["department_name"] == "CS"

    # Duplicate employee code inside tenant must return 409
    r_dup = await client.post("/hr/employees", json={
        "employee_code": "EMP-101",
        "full_name": "Duplicate",
        "designation": "Lecturer",
    })
    assert r_dup.status_code == 409

    # Beta configured as SCHOOL_K12 by Super Admin gets VACATION leave type + CLASS_ALLOW component
    await login(client, seed["admin"])
    await client.put(f"/colleges/{seed['c2']}/config", json={"institution_type": "SCHOOL_K12", "apply_preset_defaults": True})
    await login(client, seed["iqac2"])
    codes2 = {item["code"] for item in (await client.get("/hr/leave-types")).json()}
    assert "VACATION" in codes2 and "MATERNITY" in codes2
    comp_codes2 = {c["code"] for c in (await client.get("/hr/salary-components")).json()}
    assert "CLASS_ALLOW" in comp_codes2

    r_tch = await client.post("/hr/employees", json={
        "employee_code": "TCH-01",
        "full_name": "Ms. Priya Sharma",
        "designation": "PGT Mathematics",
        "cadre_type": "TEACHING",
        "highest_qualification": "M.Sc, B.Ed, CTET",
        "bed_ctet_qualified": True,
        "is_class_teacher": True,
    })
    assert r_tch.status_code == 201
    assert r_tch.json()["bed_ctet_qualified"] is True
    assert r_tch.json()["is_class_teacher"] is True


@pytest.mark.asyncio
async def test_leave_workflow_balances_lwp_and_payroll_runner(client, seed, reg1):
    await login(client, seed["iqac1"])
    r_emp = await client.post("/hr/employees", json={
        "employee_code": "EMP-201",
        "full_name": "Prof. Arjun Menon",
        "email": "arjun@alpha.edu",
        "department_id": reg1["department"],
        "designation": "Associate Professor",
        "cadre_type": "TEACHING",
        "bank_name": "HDFC Bank",
        "bank_account_no": "50100987654",
    })
    emp_id = r_emp.json()["id"]

    # Configure salary structure: Basic=40000, DA=50%(20000), HRA=20%(8000), AGP=6000 => Gross=74000; PF=12%(4800), PT=200 => Base Ded=5000
    r_sal = await client.put(f"/hr/employees/{emp_id}/salary-structure", json={
        "pay_grade": "7th CPC Level 12",
        "basic_pay": 40000,
        "components": [
            {"code": "DA", "name": "Dearness Allowance", "type": "EARNING", "calc_mode": "PCT_OF_BASIC", "value": 50},
            {"code": "HRA", "name": "House Rent Allowance", "type": "EARNING", "calc_mode": "PCT_OF_BASIC", "value": 20},
            {"code": "AGP", "name": "Academic Allowance", "type": "EARNING", "calc_mode": "FIXED", "value": 6000},
            {"code": "PF", "name": "Provident Fund", "type": "DEDUCTION", "calc_mode": "PCT_OF_BASIC", "value": 12},
            {"code": "PT", "name": "Professional Tax", "type": "DEDUCTION", "calc_mode": "FIXED", "value": 200},
        ],
    })
    assert r_sal.status_code == 200
    assert r_sal.json()["gross_monthly"] == 74000.0
    assert r_sal.json()["total_deductions"] == 5000.0
    assert r_sal.json()["net_monthly"] == 69000.0

    leave_types = {lt["code"]: lt["id"] for lt in (await client.get("/hr/leave-types")).json()}

    # Exceeding paid CL quota (12d) -> rejected 422
    r_over = await client.post("/hr/leave-applications", json={
        "employee_id": emp_id,
        "leave_type_id": leave_types["CL"],
        "start_date": "2026-10-01",
        "end_date": "2026-10-18",
        "total_days": 18,
        "reason": "Long trip",
    })
    assert r_over.status_code == 422 and "Insufficient CL leave balance" in r_over.json()["detail"]

    # Apply 2 days paid CL + approve
    r_cl = await client.post("/hr/leave-applications", json={
        "employee_id": emp_id,
        "leave_type_id": leave_types["CL"],
        "start_date": "2026-10-05",
        "end_date": "2026-10-06",
        "reason": "Personal work",
    })
    assert r_cl.status_code == 201
    r_rev_cl = await client.post(f"/hr/leave-applications/{r_cl.json()['id']}/review", json={
        "decision": "APPROVED", "remarks": "Approved by Dean",
    })
    assert r_rev_cl.status_code == 200 and r_rev_cl.json()["status"] == "APPROVED"

    # Apply 2 days unpaid LWP in Oct 2026 (31 days in Oct) + approve
    r_lwp = await client.post("/hr/leave-applications", json={
        "employee_id": emp_id,
        "leave_type_id": leave_types["LWP"],
        "start_date": "2026-10-12",
        "end_date": "2026-10-13",
        "reason": "Extended unpaid leave",
    })
    assert r_lwp.status_code == 201
    await client.post(f"/hr/leave-applications/{r_lwp.json()['id']}/review", json={"decision": "APPROVED"})

    # Run monthly payroll for Oct 2026 -> auto computes 2 LOP days out of 31 working days
    r_run = await client.post("/hr/payroll-runs/execute", json={"month": 10, "year": 2026})
    assert r_run.status_code == 201, r_run.text
    run_id = r_run.json()["id"]
    assert r_run.json()["total_employees"] == 1
    assert r_run.json()["total_gross"] == 74000.0

    slips = (await client.get(f"/hr/payroll-runs/{run_id}/payslips")).json()
    assert len(slips) == 1
    slip = slips[0]
    expected_lop = round((74000.0 / 31.0) * 2.0, 2)
    assert slip["working_days"] == 31
    assert slip["lop_days"] == 2.0
    assert slip["paid_days"] == 29.0
    assert slip["total_deductions"] == round(5000.0 + expected_lop, 2)
    assert slip["net_pay"] == round(74000.0 - 5000.0 - expected_lop, 2)

    # Finalize & Mark Paid -> prevents re-execution (409)
    r_fin = await client.post(f"/hr/payroll-runs/{run_id}/finalize", json={"mark_paid": True, "payment_ref_prefix": "NEFT"})
    assert r_fin.status_code == 200 and r_fin.json()["status"] == "PAID"
    assert (await client.post("/hr/payroll-runs/execute", json={"month": 10, "year": 2026})).status_code == 409

    # Download Payslip PDF & Payroll Excel Register
    r_pdf = await client.get(f"/hr/payslips/{slip['id']}/pdf")
    assert r_pdf.status_code == 200
    assert r_pdf.headers["content-type"] == "application/pdf"
    assert r_pdf.content.startswith(b"%PDF-1.4")

    r_xlsx = await client.get(f"/hr/payroll-runs/{run_id}/export.xlsx")
    assert r_xlsx.status_code == 200
    assert r_xlsx.content[:2] == b"PK"  # valid ZIP/XLSX container


@pytest.mark.asyncio
async def test_hr_dynamic_rbac_self_service_and_payroll_protection(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    hr_role_id = next(r["id"] for r in roles if r["code"] == "HR_MANAGER")
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")

    # Create HR Manager user, two regular Faculty users, and one Student Portal user
    u_hr = (await client.post("/users", json={"email": "hr@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": hr_role_id})).json()["id"]
    u_fac1 = (await client.post("/users", json={"email": "fac1@alpha.edu", "password": "pw", "role": "faculty"})).json()["id"]
    u_fac2 = (await client.post("/users", json={"email": "fac2@alpha.edu", "password": "pw", "role": "faculty"})).json()["id"]
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26HR01", "name": "Kid"})).json()["id"]
    await client.post("/users", json={"email": "st.hr@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": stu_role_id, "linked_student_id": st1})

    # HR_MANAGER logs in -> manages staff & payroll, but blocked 403 from Core OBE Users/Finance
    await login(client, "hr@alpha.edu")
    assert (await client.get("/users")).status_code == 403
    assert (await client.get("/finance/stats")).status_code == 403

    emp1 = (await client.post("/hr/employees", json={
        "employee_code": "FAC-01", "full_name": "Faculty One", "user_id": u_fac1, "designation": "Assistant Professor",
    })).json()
    emp2 = (await client.post("/hr/employees", json={
        "employee_code": "FAC-02", "full_name": "Faculty Two", "user_id": u_fac2, "designation": "Assistant Professor",
    })).json()

    await client.put(f"/hr/employees/{emp1['id']}/salary-structure", json={"basic_pay": 30000, "components": []})
    await client.put(f"/hr/employees/{emp2['id']}/salary-structure", json={"basic_pay": 50000, "components": []})
    run = (await client.post("/hr/payroll-runs/execute", json={"month": 11, "year": 2026})).json()
    slips = (await client.get(f"/hr/payroll-runs/{run['id']}/payslips")).json()
    slip1_id = next(s["id"] for s in slips if s["employee_id"] == emp1["id"])
    slip2_id = next(s["id"] for s in slips if s["employee_id"] == emp2["id"])

    # Faculty 1 logs in -> can view own profile, apply own leave, view own payslip & PDF; BLOCKED 403 from directory, payroll run, or Faculty 2's payslip!
    await login(client, "fac1@alpha.edu")
    assert (await client.get("/hr/employees")).status_code == 403
    assert (await client.post("/hr/payroll-runs/execute", json={"month": 12, "year": 2026})).status_code == 403
    assert (await client.get(f"/hr/payslips/{slip2_id}/pdf")).status_code == 403
    assert (await client.get(f"/hr/payslips/{slip2_id}")).status_code == 403

    my_slips = (await client.get("/hr/my-payslips")).json()
    assert len(my_slips) == 1 and my_slips[0]["id"] == slip1_id
    assert (await client.get(f"/hr/payslips/{slip1_id}/pdf")).status_code == 200

    ltypes = {lt["code"]: lt["id"] for lt in (await client.get("/hr/leave-types")).json()}
    # Applying leave on behalf of another employee -> 403
    assert (await client.post("/hr/leave-applications", json={
        "employee_id": emp2["id"], "leave_type_id": ltypes["CL"],
        "start_date": "2026-11-10", "end_date": "2026-11-10", "reason": "Spoof",
    })).status_code == 403
    # Applying own leave -> 201
    r_self_lv = await client.post("/hr/leave-applications", json={
        "leave_type_id": ltypes["CL"],
        "start_date": "2026-11-10", "end_date": "2026-11-11", "reason": "Medical checkup",
    })
    assert r_self_lv.status_code == 201
    my_lv = (await client.get("/hr/my-leaves")).json()
    assert len(my_lv["applications"]) == 1

    # Student Portal user -> completely blocked from all HR routes
    await login(client, "st.hr@alpha.edu")
    assert (await client.get("/hr/my-profile")).status_code == 403
    assert (await client.get("/hr/my-leaves")).status_code == 403
    assert (await client.get("/hr/employees")).status_code == 403


@pytest.mark.asyncio
async def test_hr_cross_tenant_isolation(client, seed):
    await login(client, seed["iqac1"])
    emp = (await client.post("/hr/employees", json={
        "employee_code": "ALP-01", "full_name": "Alpha Staff", "designation": "Coordinator",
    })).json()
    await client.put(f"/hr/employees/{emp['id']}/salary-structure", json={"basic_pay": 25000, "components": []})
    run = (await client.post("/hr/payroll-runs/execute", json={"month": 9, "year": 2026})).json()
    slip_id = (await client.get(f"/hr/payroll-runs/{run['id']}/payslips")).json()[0]["id"]

    # Beta tenant cannot inspect, delete, run reports on, or download Alpha's HR objects
    await login(client, seed["iqac2"])
    assert len((await client.get("/hr/employees")).json()) == 0
    assert (await client.delete(f"/hr/employees/{emp['id']}")).status_code == 404
    assert (await client.get(f"/hr/payroll-runs/{run['id']}/payslips")).status_code == 404
    assert (await client.get(f"/hr/payslips/{slip_id}/pdf")).status_code == 404


@pytest.mark.asyncio
async def test_sync_staff_users_into_hr_and_payroll(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")
    st = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26SY01", "name": "Stu"})).json()["id"]

    # Create 1 regular faculty without sync_to_hr, 1 student portal user, and 1 faculty WITH sync_to_hr=True
    await client.post("/users", json={
        "email": "existing.fac@alpha.edu",
        "password": "pw",
        "role": "faculty",
        "full_name": "Prof. Existing",
        "phone": "+91 9811122233",
        "highest_qualification": "M.Tech",
    })
    await client.post("/users", json={
        "email": "stud.skip@alpha.edu",
        "password": "pw",
        "role": "faculty",
        "custom_role_id": stu_role_id,
        "linked_student_id": st,
        "sync_to_hr": True,
    })
    r_auto = await client.post("/users", json={
        "email": "auto.hr@alpha.edu",
        "password": "pw",
        "role": "faculty",
        "full_name": "Dr. Auto HR",
        "phone": "+91 9844455566",
        "highest_qualification": "Ph.D",
        "phd_awarded": True,
        "sync_to_hr": True,
    })
    assert r_auto.status_code == 201

    emps_before = (await client.get("/hr/employees")).json()
    emails_before = {e["email"] for e in emps_before}
    assert "auto.hr@alpha.edu" in emails_before
    assert "stud.skip@alpha.edu" not in emails_before
    assert "existing.fac@alpha.edu" not in emails_before

    ana_before = (await client.get("/hr/analytics")).json()
    assert ana_before["unsynced_staff_users_count"] >= 2  # iqac1 + hod1 + existing.fac

    # Sync remaining staff users via POST /hr/employees/sync-users
    r_sync = await client.post("/hr/employees/sync-users")
    assert r_sync.status_code == 200
    assert r_sync.json()["created_count"] >= 2

    emps_after = (await client.get("/hr/employees")).json()
    emails_after = {e["email"] for e in emps_after}
    assert "existing.fac@alpha.edu" in emails_after
    assert "iqac@alpha.edu" in emails_after
    assert "stud.skip@alpha.edu" not in emails_after

    ana_after = (await client.get("/hr/analytics")).json()
    assert ana_after["unsynced_staff_users_count"] == 0

