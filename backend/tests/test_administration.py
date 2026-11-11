"""Tests for Phase 16 (Module #18): Administration, Fixed Assets, Vendors & Compliance DMS."""
from datetime import date, timedelta
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_assets_maintenance_warranties_and_60d_expiry_alerts(client, seed, reg1):
    await login(client, seed["iqac1"])
    exp_25 = (date.today() + timedelta(days=25)).isoformat()
    r_ast = await client.post("/administration/assets", json={
        "asset_tag": "AST-CNC-01",
        "name": "CNC Vertical Milling Trainer",
        "category": "LAB_EQUIPMENT",
        "department_id": reg1["department"],
        "location_room": "CAD/CAM Lab",
        "purchase_value": 1250000,
        "warranty_expiry": exp_25,
        "condition": "GOOD",
    })
    assert r_ast.status_code == 201, r_ast.text
    asset_id = r_ast.json()["id"]

    # Duplicate asset tag -> 409
    assert (await client.post("/administration/assets", json={
        "asset_tag": "AST-CNC-01", "name": "Dup",
    })).status_code == 409

    # Log maintenance & inspect 60-day warranty alert
    r_m = await client.post(f"/administration/assets/{asset_id}/maintenance", json={
        "service_type": "CALIBRATION", "vendor_name": "Siemens Tech", "cost": 4500,
        "remarks": "Annual spindle calibration", "new_condition": "GOOD",
    })
    assert r_m.status_code == 201

    assets = (await client.get("/administration/assets")).json()
    assert len(assets) == 1 and assets[0]["expiry_alert"] is True
    assert len(assets[0]["maintenance_logs"]) == 1

    ana = (await client.get("/administration/analytics")).json()
    assert ana["total_assets"] == 1 and ana["expiring_warranties_60d"] == 1


@pytest.mark.asyncio
async def test_vendors_and_multi_stage_purchase_requisition_workflow(client, seed, reg1):
    await login(client, seed["iqac1"])
    v = (await client.post("/administration/vendors", json={
        "vendor_code": "VND-IT01", "name": "Apex Compute Systems",
        "category": "IT_HARDWARE", "gstin": "33AABCA1234Z1Z5", "contact_person": "Ramesh",
    })).json()
    assert (await client.post("/administration/vendors", json={"vendor_code": "VND-IT01", "name": "Dup"})).status_code == 409

    pr = (await client.post("/administration/requisitions", json={
        "department_id": reg1["department"],
        "vendor_id": v["id"],
        "title": "High-Density Lab Workstations",
        "items": [
            {"item_name": "Workstation i7", "qty": 10, "unit_price": 65000},
            {"item_name": "27-inch Monitor", "qty": 10, "unit_price": 15000},
        ],
    })).json()
    assert pr["status"] == "DRAFT" and pr["total_estimated_amount"] == 800000.0
    pr_id = pr["id"]

    # Skipping straight from DRAFT -> PO_ISSUED must fail 422
    assert (await client.post(f"/administration/requisitions/{pr_id}/transition", json={
        "next_status": "PO_ISSUED",
    })).status_code == 422

    # Valid sequential state progression
    assert (await client.post(f"/administration/requisitions/{pr_id}/transition", json={"next_status": "HOD_APPROVED"})).json()["status"] == "HOD_APPROVED"
    assert (await client.post(f"/administration/requisitions/{pr_id}/transition", json={"next_status": "FINANCE_CLEARED"})).json()["status"] == "FINANCE_CLEARED"
    r_po = await client.post(f"/administration/requisitions/{pr_id}/transition", json={"next_status": "PO_ISSUED"})
    assert r_po.status_code == 200 and r_po.json()["status"] == "PO_ISSUED" and r_po.json()["po_number"].startswith("PO-")


@pytest.mark.asyncio
async def test_dms_multipart_upload_binary_download_mous_and_expiry_alerts(client, seed):
    await login(client, seed["iqac1"])
    exp_15 = (date.today() + timedelta(days=15)).isoformat()
    pdf_stub = b"%PDF-1.4\n%Fire NOC Stub Content\n%%EOF"

    r_up = await client.post(
        "/administration/documents/upload",
        data={
            "doc_code": "NOC-FIRE-2026",
            "title": "Fire & Rescue Safety NOC Certificate",
            "category": "FIRE_SAFETY_NOC",
            "issuing_authority": "State Fire Department",
            "expiry_date": exp_15,
        },
        files={"file": ("fire_noc.pdf", pdf_stub, "application/pdf")},
    )
    assert r_up.status_code == 201, r_up.text
    doc_id = r_up.json()["id"]

    # Download exact stored file bytes
    r_dl = await client.get(f"/administration/documents/{doc_id}/file")
    assert r_dl.status_code == 200 and r_dl.content == pdf_stub

    # Log Industry MoU expiring in 20 days
    r_mou = await client.post("/administration/mous", json={
        "partner_name": "Bosch Rexroth Automation",
        "partner_type": "INDUSTRY",
        "purpose": "Robotics & PLC Student Certification Lab",
        "valid_until": (date.today() + timedelta(days=20)).isoformat(),
    })
    assert r_mou.status_code == 201

    ana = (await client.get("/administration/analytics")).json()
    assert ana["expiring_documents_60d"] == 1
    assert ana["expiring_mous_60d"] == 1


@pytest.mark.asyncio
async def test_administration_dynamic_rbac_estate_finance_student_isolation(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    estate_role_id = next(r["id"] for r in roles if r["code"] == "ESTATE_ADMIN")
    fin_role_id = next(r["id"] for r in roles if r["code"] == "FINANCE_OFFICER")
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")

    await client.post("/users", json={"email": "estate@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": estate_role_id})
    await client.post("/users", json={"email": "fin.pr@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": fin_role_id})
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26AD1", "name": "Kid"})).json()["id"]
    await client.post("/users", json={"email": "stu.adm@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": stu_role_id, "linked_student_id": st1})

    # Estate Admin manages assets, vendors, PR creation, DMS, and HOD/Estate stage — blocked from HR
    await login(client, "estate@alpha.edu")
    assert (await client.get("/hr/employees")).status_code == 403
    assert (await client.post("/administration/assets", json={"asset_tag": "SB-01", "name": "Smartboard 75"})).status_code == 201
    pr = (await client.post("/administration/requisitions", json={
        "title": "Campus CCTV", "items": [{"item_name": "IP Camera", "qty": 4, "unit_price": 5000}],
    })).json()
    assert (await client.post(f"/administration/requisitions/{pr['id']}/transition", json={"next_status": "HOD_APPROVED"})).status_code == 200

    # Finance Officer can clear FINANCE_CLEARED step on PR, blocked from creating Assets/DMS
    await login(client, "fin.pr@alpha.edu")
    assert (await client.post("/administration/assets", json={"asset_tag": "BAD", "name": "Bad"})).status_code == 403
    assert (await client.post("/administration/documents", json={"doc_code": "D1", "title": "Bad"})).status_code == 403
    assert (await client.post(f"/administration/requisitions/{pr['id']}/transition", json={"next_status": "FINANCE_CLEARED"})).status_code == 200

    # Student Portal completely blocked 403
    await login(client, "stu.adm@alpha.edu")
    assert (await client.get("/administration/analytics")).status_code == 403
    assert (await client.get("/administration/documents")).status_code == 403


@pytest.mark.asyncio
async def test_administration_cross_tenant_isolation(client, seed):
    await login(client, seed["iqac1"])
    a = (await client.post("/administration/assets", json={"asset_tag": "ALP-A1", "name": "Alpha Server"})).json()
    doc = (await client.post("/administration/documents", json={"doc_code": "ALP-NOC", "title": "Alpha NOC"})).json()

    await login(client, seed["iqac2"])
    assert len((await client.get("/administration/assets")).json()) == 0
    assert len((await client.get("/administration/documents")).json()) == 0
    assert (await client.delete(f"/administration/assets/{a['id']}")).status_code == 404
    assert (await client.delete(f"/administration/documents/{doc['id']}")).status_code == 404

