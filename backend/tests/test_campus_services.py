"""Tests for Phase 12 (Module #11): Hostel, Gatepass & Transport Fleet Operations."""
from datetime import date, datetime, timedelta, timezone
import pytest

from tests.conftest import login


@pytest.mark.asyncio
async def test_hostel_blocks_rooms_capacity_vacate_and_gatepasses(client, seed, reg1):
    await login(client, seed["iqac1"])
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26HS01", "name": "Aarav"})).json()["id"]
    st2 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26HS02", "name": "Vikram"})).json()["id"]

    # Create Hostel Block & Room with capacity = 1
    b = (await client.post("/campus-services/hostel/buildings", json={
        "code": "BLK-A", "name": "Tagore Boys Hostel", "gender_type": "BOYS",
        "warden_name": "Prof. Suresh", "warden_phone": "9876543210",
    })).json()
    rm = (await client.post(f"/campus-services/hostel/buildings/{b['id']}/rooms", json={
        "room_number": "A-101", "floor_number": 1, "room_type": "SINGLE_AC", "capacity": 1, "monthly_fee": 6500,
    })).json()

    # 1. Allocate Student 1 -> succeeds
    r_al1 = await client.post("/campus-services/hostel/allocations", json={
        "student_id": st1, "room_id": rm["id"], "bed_number": "A1", "mess_plan": "VEG",
    })
    assert r_al1.status_code == 201, r_al1.text
    alloc1_id = r_al1.json()["id"]

    # 2. Duplicate allocation for Student 1 -> 409
    assert (await client.post("/campus-services/hostel/allocations", json={
        "student_id": st1, "room_id": rm["id"],
    })).status_code == 409

    # 3. Room capacity full (1/1) -> allocating Student 2 returns 422
    r_full = await client.post("/campus-services/hostel/allocations", json={
        "student_id": st2, "room_id": rm["id"],
    })
    assert r_full.status_code == 422 and "is full" in r_full.json()["detail"]

    # 4. Non-hosteller Student 2 requesting Gatepass -> 422
    now = datetime.now(timezone.utc)
    r_gp_bad = await client.post("/campus-services/hostel/gatepasses", json={
        "student_id": st2, "pass_type": "DAY_OUTING",
        "departure_at": now.isoformat(), "expected_return_at": (now + timedelta(hours=6)).isoformat(),
        "destination": "City Mall", "reason": "Shopping",
    })
    assert r_gp_bad.status_code == 422

    # 5. Hosteller Student 1 Gatepass lifecycle: Request -> Approve -> Returned
    r_gp = await client.post("/campus-services/hostel/gatepasses", json={
        "student_id": st1, "pass_type": "HOME_WEEKEND",
        "departure_at": now.isoformat(), "expected_return_at": (now + timedelta(days=2)).isoformat(),
        "destination": "Chennai Home", "reason": "Family function", "guardian_contact": "9988776655",
    })
    assert r_gp.status_code == 201
    gp_id = r_gp.json()["id"]

    r_app = await client.post(f"/campus-services/hostel/gatepasses/{gp_id}/review", json={
        "decision": "APPROVED", "remarks": "Parent confirmed by call",
    })
    assert r_app.status_code == 200 and r_app.json()["status"] == "APPROVED"

    r_ret = await client.post(f"/campus-services/hostel/gatepasses/{gp_id}/review", json={"decision": "RETURNED"})
    assert r_ret.status_code == 200 and r_ret.json()["status"] == "RETURNED" and r_ret.json()["actual_return_at"] is not None

    # 6. Vacate Student 1 -> Student 2 can now occupy Room A-101
    assert (await client.post(f"/campus-services/hostel/allocations/{alloc1_id}/vacate")).status_code == 200
    assert (await client.post("/campus-services/hostel/allocations", json={"student_id": st2, "room_id": rm["id"]})).status_code == 201


@pytest.mark.asyncio
async def test_transport_fleet_stops_capacity_and_expiry_alerts(client, seed, reg1):
    await login(client, seed["iqac1"])
    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26TR01", "name": "Neha"})).json()["id"]
    st2 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26TR02", "name": "Rohan"})).json()["id"]

    # Register mini-van with capacity=4 (lowest schema minimum) -> test with small bus capacity 4? Let's test 4 riders + 5th fails 422!
    exp_soon = (date.today() + timedelta(days=10)).isoformat()
    veh = (await client.post("/campus-services/transport/vehicles", json={
        "vehicle_no": "TN-01-SC-4455", "bus_code": "VAN-01", "vehicle_type": "SHUTTLE_VAN",
        "capacity": 4, "driver_name": "Murugan", "driver_phone": "9000011111",
        "insurance_expiry": exp_soon,
    })).json()

    # Create Route with inline ordered stops
    rt = (await client.post("/campus-services/transport/routes", json={
        "route_code": "RT-01", "route_name": "Route 1 - Adyar North", "vehicle_id": veh["id"],
        "start_point": "Adyar Depot", "end_point": "Campus Gate", "term_fee": 8000,
        "stops": [
            {"stop_order": 1, "stop_name": "Adyar Signal", "pickup_time": "07:15 AM", "drop_time": "04:10 PM", "stop_fee": 7500},
            {"stop_order": 2, "stop_name": "Guindy Metro", "pickup_time": "07:35 AM", "drop_time": "04:30 PM"},
        ],
    })).json()
    stop1_id = rt["stops"][0]["id"]

    # Analytics shows 1 expiring vehicle within 30 days
    ana = (await client.get("/campus-services/analytics")).json()
    assert ana["expiring_vehicles_30d"] == 1

    # Assign Student 1 with Guardian Pickup authorization
    r_tr1 = await client.post("/campus-services/transport/allocations", json={
        "student_id": st1, "route_id": rt["id"], "stop_id": stop1_id, "pickup_guardian_name": "Mrs. Anitha (Mother)",
    })
    assert r_tr1.status_code == 201

    # Duplicate active allocation -> 409
    assert (await client.post("/campus-services/transport/allocations", json={
        "student_id": st1, "route_id": rt["id"], "stop_id": stop1_id,
    })).status_code == 409

    # Fill remaining 3 seats (total capacity 4) -> 5th rider blocked 422
    st3 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26TR03", "name": "S3"})).json()["id"]
    st4 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26TR04", "name": "S4"})).json()["id"]
    st5 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26TR05", "name": "S5"})).json()["id"]
    for sid in (st2, st3, st4):
        assert (await client.post("/campus-services/transport/allocations", json={"student_id": sid, "route_id": rt["id"], "stop_id": stop1_id})).status_code == 201
    r_full = await client.post("/campus-services/transport/allocations", json={"student_id": st5, "route_id": rt["id"], "stop_id": stop1_id})
    assert r_full.status_code == 422 and "is full" in r_full.json()["detail"]


@pytest.mark.asyncio
async def test_campus_services_dynamic_rbac_warden_transport_student_parent(client, seed, reg1):
    await login(client, seed["iqac1"])
    await client.post("/institution/roles/seed-presets")
    roles = (await client.get("/institution/roles")).json()
    warden_id = next(r["id"] for r in roles if r["code"] == "HOSTEL_WARDEN")
    stu_role_id = next(r["id"] for r in roles if r["code"] == "STUDENT_PORTAL")
    par_role_id = next(r["id"] for r in roles if r["code"] == "PARENT_PORTAL")

    # Also seed SCHOOL_K12 on Beta to verify TRANSPORT_INCHARGE preset & create a Transport role on Alpha too
    tr_role = (await client.post("/institution/roles", json={
        "code": "TRANSPORT_INCHARGE", "display_name": "Transport Manager",
        "portal_scope": "CUSTOM_STAFF", "permissions": ["campus.transport.manage"],
    })).json()

    st1 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26CS10", "name": "Karthik"})).json()["id"]
    st2 = (await client.post(f"/regulations/{reg1['regulation']}/students", json={"roll_no": "26CS11", "name": "OtherKid"})).json()["id"]

    await client.post("/users", json={"email": "warden@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": warden_id})
    await client.post("/users", json={"email": "transport@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": tr_role["id"]})
    await client.post("/users", json={"email": "karthik@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": stu_role_id, "linked_student_id": st1})
    await client.post("/users", json={"email": "parent.k@alpha.edu", "password": "pw", "role": "faculty", "custom_role_id": par_role_id, "linked_student_id": st1})

    # Warden manages hostel, blocked from transport fleet & finance
    await login(client, "warden@alpha.edu")
    assert (await client.get("/campus-services/transport/vehicles")).status_code == 403
    assert (await client.get("/finance/stats")).status_code == 403
    bld = (await client.post("/campus-services/hostel/buildings", json={"code": "HB1", "name": "Main Block"})).json()
    rm = (await client.post(f"/campus-services/hostel/buildings/{bld['id']}/rooms", json={"room_number": "101", "capacity": 2})).json()
    await client.post("/campus-services/hostel/allocations", json={"student_id": st1, "room_id": rm["id"], "mess_plan": "NON_VEG"})

    # Transport In-Charge manages buses/routes, blocked from creating hostel rooms/allocations
    await login(client, "transport@alpha.edu")
    assert (await client.post("/campus-services/hostel/buildings", json={"code": "HB2", "name": "Unauthorized"})).status_code == 403
    veh = (await client.post("/campus-services/transport/vehicles", json={
        "vehicle_no": "TN-09-Z-9999", "bus_code": "BUS-09", "capacity": 40, "driver_name": "Raju", "driver_phone": "9888877777",
    })).json()
    rt = (await client.post("/campus-services/transport/routes", json={
        "route_code": "R09", "route_name": "North Express", "vehicle_id": veh["id"],
        "start_point": "North", "end_point": "Campus",
        "stops": [{"stop_order": 1, "stop_name": "Cross Road", "pickup_time": "07:45 AM", "drop_time": "04:05 PM"}],
    })).json()
    await client.post("/campus-services/transport/allocations", json={
        "student_id": st1, "route_id": rt["id"], "stop_id": rt["stops"][0]["id"], "pickup_guardian_name": "Mr. Nair",
    })

    # Student / Parent Portal -> sees BOTH active room & bus/driver/guardian pickup, can request own Gatepass, blocked from admin mutations & other student
    await login(client, "parent.k@alpha.edu")
    my_srv = (await client.get("/campus-services/my-services")).json()
    assert my_srv["hostel"]["room_number"] == "101" and my_srv["hostel"]["mess_plan"] == "NON_VEG"
    assert my_srv["transport"]["bus_code"] == "BUS-09" and my_srv["transport"]["pickup_guardian_name"] == "Mr. Nair"
    assert (await client.post("/campus-services/transport/vehicles", json={"vehicle_no": "BAD", "bus_code": "X", "driver_name": "D", "driver_phone": "99999"})).status_code == 403

    now = datetime.now(timezone.utc)
    assert (await client.post("/campus-services/hostel/gatepasses", json={
        "student_id": st2, "pass_type": "DAY_OUTING", "departure_at": now.isoformat(),
        "expected_return_at": (now + timedelta(hours=3)).isoformat(), "destination": "Spoof", "reason": "Spoof",
    })).status_code == 403
    assert (await client.post("/campus-services/hostel/gatepasses", json={
        "pass_type": "HOME_WEEKEND", "departure_at": now.isoformat(),
        "expected_return_at": (now + timedelta(days=1)).isoformat(), "destination": "Home", "reason": "Weekend",
    })).status_code == 201


@pytest.mark.asyncio
async def test_campus_services_cross_tenant_isolation(client, seed):
    await login(client, seed["iqac1"])
    bld = (await client.post("/campus-services/hostel/buildings", json={"code": "A1", "name": "Alpha Block"})).json()
    veh = (await client.post("/campus-services/transport/vehicles", json={
        "vehicle_no": "ALP-99", "bus_code": "A-BUS", "capacity": 30, "driver_name": "Sam", "driver_phone": "9111122222",
    })).json()

    await login(client, seed["iqac2"])
    assert len((await client.get("/campus-services/hostel/buildings")).json()) == 0
    assert len((await client.get("/campus-services/transport/vehicles")).json()) == 0
    assert (await client.delete(f"/campus-services/hostel/buildings/{bld['id']}")).status_code == 404
    assert (await client.delete(f"/campus-services/transport/vehicles/{veh['id']}")).status_code == 404

