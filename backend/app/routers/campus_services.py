"""Hostel, Gatepass & Transport Fleet Router (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools & Colleges/Universities with Fine-Grained RBAC:
- Analytics: GET /campus-services/analytics
- Hostels: GET/POST/DELETE /campus-services/hostel/buildings, POST/DELETE rooms,
  GET/POST /campus-services/hostel/allocations, POST allocations/{id}/vacate,
  GET/POST /campus-services/hostel/gatepasses, POST gatepasses/{id}/review
- Transport: GET/POST/DELETE /campus-services/transport/vehicles,
  GET/POST/DELETE /campus-services/transport/routes, POST/DELETE stops,
  GET/POST/DELETE /campus-services/transport/allocations
- Self-Service (Student / Parent): GET /campus-services/my-services
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import Student, User
from app.models.campus_services import (
    HostelAllocation,
    HostelBuilding,
    HostelGatepass,
    HostelRoom,
    TransportAllocation,
    TransportRoute,
    TransportStop,
    TransportVehicle,
)
from app.services.campus_services import (
    allocate_hostel_bed,
    allocate_transport_seat,
    get_campus_services_analytics,
    request_hostel_gatepass,
    review_hostel_gatepass,
    vacate_hostel_bed,
)
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped, user_has_permission

router = APIRouter(prefix="/campus-services", tags=["campus-services"])


class HostelBuildingIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=30)
    name: str = Field(..., min_length=1, max_length=150)
    gender_type: str = Field("BOYS")
    total_floors: int = Field(3, ge=1, le=30)
    warden_name: str | None = None
    warden_phone: str | None = None
    notes: str | None = None


class HostelRoomIn(BaseModel):
    room_number: str = Field(..., min_length=1, max_length=40)
    floor_number: int = Field(1, ge=0, le=30)
    room_type: str = Field("NON_AC_4SHARING")
    capacity: int = Field(4, ge=1, le=30)
    monthly_fee: float = Field(5500.0, ge=0.0)
    amenities: str | None = None


class HostelAllocateIn(BaseModel):
    student_id: int
    room_id: int
    bed_number: str | None = None
    mess_plan: str = Field("VEG")
    academic_year: str = Field("2026-2027")
    remarks: str | None = None


class GatepassIn(BaseModel):
    student_id: int | None = None
    pass_type: str = Field("HOME_WEEKEND")
    departure_at: datetime
    expected_return_at: datetime
    destination: str = Field(..., min_length=2, max_length=150)
    reason: str = Field(..., min_length=2, max_length=400)
    guardian_contact: str | None = None


class GatepassReviewIn(BaseModel):
    decision: str = Field(..., min_length=3)  # APPROVED | REJECTED | RETURNED
    remarks: str | None = None


class VehicleIn(BaseModel):
    vehicle_no: str = Field(..., min_length=2, max_length=40)
    bus_code: str = Field(..., min_length=1, max_length=30)
    vehicle_type: str = Field("SCHOOL_BUS")
    capacity: int = Field(45, ge=4, le=120)
    driver_name: str = Field(..., min_length=2, max_length=120)
    driver_phone: str = Field(..., min_length=5, max_length=40)
    attendant_name: str | None = None
    attendant_phone: str | None = None
    insurance_expiry: date | None = None
    fc_expiry: date | None = None
    gps_tracker_id: str | None = None


class StopIn(BaseModel):
    stop_order: int = Field(1, ge=1, le=100)
    stop_name: str = Field(..., min_length=1, max_length=150)
    pickup_time: str = Field("07:30 AM")
    drop_time: str = Field("04:15 PM")
    stop_fee: float | None = Field(None, ge=0.0)


class RouteIn(BaseModel):
    route_code: str = Field(..., min_length=1, max_length=30)
    route_name: str = Field(..., min_length=2, max_length=180)
    vehicle_id: int | None = None
    start_point: str = Field(..., min_length=1, max_length=120)
    end_point: str = Field("Campus", min_length=1, max_length=120)
    term_fee: float = Field(9000.0, ge=0.0)
    stops: list[StopIn] = Field(default_factory=list)


class TransportAllocateIn(BaseModel):
    student_id: int
    route_id: int
    stop_id: int
    academic_year: str = Field("2026-2027")
    pickup_guardian_name: str | None = None


# ---------------------------------------------------------------------------
# Analytics
# ---------------------------------------------------------------------------
@router.get("/analytics")
async def get_analytics_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("campus.hostel.manage", "campus.transport.manage", "campus.services.view_own")),
) -> dict[str, Any]:
    if user_has_permission(user, "campus.hostel.manage", "campus.transport.manage"):
        data = await get_campus_services_analytics(session, tenant_id)
        data["scope"] = "ORG"
        return data

    linked_stu_id = getattr(user, "_linked_student_id", None)
    if not linked_stu_id:
        return {"scope": "SELF", "student_linked": False}

    h_alloc = (
        await session.execute(
            scoped(select(HostelAllocation), HostelAllocation, tenant_id).where(
                HostelAllocation.student_id == linked_stu_id, HostelAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one_or_none()
    t_alloc = (
        await session.execute(
            scoped(select(TransportAllocation), TransportAllocation, tenant_id).where(
                TransportAllocation.student_id == linked_stu_id, TransportAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one_or_none()
    return {
        "scope": "SELF",
        "student_linked": True,
        "has_hostel": h_alloc is not None,
        "has_transport": t_alloc is not None,
    }


# ---------------------------------------------------------------------------
# Hostel Buildings, Rooms, Allocations & Gatepasses
# ---------------------------------------------------------------------------
@router.get("/hostel/buildings")
async def list_hostel_buildings(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage", "campus.services.view_own")),
) -> list[dict[str, Any]]:
    buildings = (
        await session.execute(scoped(select(HostelBuilding), HostelBuilding, tenant_id).order_by(HostelBuilding.code))
    ).scalars().all()
    active_allocs = (
        await session.execute(
            scoped(select(HostelAllocation), HostelAllocation, tenant_id).where(HostelAllocation.status == "ACTIVE")
        )
    ).scalars().all()
    occ_by_room: dict[int, int] = {}
    for a in active_allocs:
        occ_by_room[a.room_id] = occ_by_room.get(a.room_id, 0) + 1

    out: list[dict[str, Any]] = []
    for b in buildings:
        rooms = sorted(b.rooms or [], key=lambda r: (r.floor_number, r.room_number))
        out.append({
            "id": b.id,
            "code": b.code,
            "name": b.name,
            "gender_type": b.gender_type,
            "total_floors": b.total_floors,
            "warden_name": b.warden_name,
            "warden_phone": b.warden_phone,
            "notes": b.notes,
            "rooms": [
                {
                    "id": r.id,
                    "building_id": r.building_id,
                    "room_number": r.room_number,
                    "floor_number": r.floor_number,
                    "room_type": r.room_type,
                    "capacity": r.capacity,
                    "occupied_beds": occ_by_room.get(r.id, 0),
                    "available_beds": max(0, r.capacity - occ_by_room.get(r.id, 0)),
                    "monthly_fee": r.monthly_fee,
                    "amenities": r.amenities,
                    "is_active": r.is_active,
                }
                for r in rooms
            ],
        })
    return out


@router.post("/hostel/buildings", status_code=status.HTTP_201_CREATED)
async def create_hostel_building(
    body: HostelBuildingIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage")),
) -> dict[str, Any]:
    code = body.code.strip().upper()
    dup = (
        await session.execute(scoped(select(HostelBuilding), HostelBuilding, tenant_id).where(HostelBuilding.code == code))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Hostel block code {code} already exists")

    b = HostelBuilding(
        tenant_id=tenant_id,
        code=code,
        name=body.name.strip(),
        gender_type=body.gender_type.upper(),
        total_floors=body.total_floors,
        warden_name=body.warden_name,
        warden_phone=body.warden_phone,
        notes=body.notes,
    )
    session.add(b)
    await session.commit()
    await session.refresh(b)
    return {"id": b.id, "code": b.code, "name": b.name, "gender_type": b.gender_type, "rooms": []}


@router.delete("/hostel/buildings/{building_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_hostel_building(
    building_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage")),
) -> None:
    b = await require_owned(session, HostelBuilding, building_id, tenant_id)
    has_active = (
        await session.execute(
            scoped(select(HostelAllocation), HostelAllocation, tenant_id).where(
                HostelAllocation.building_id == b.id, HostelAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one_or_none()
    if has_active:
        raise HTTPException(status.HTTP_409_CONFLICT, "Cannot delete hostel block while students are actively allocated")
    await session.delete(b)
    await session.commit()


@router.post("/hostel/buildings/{building_id}/rooms", status_code=status.HTTP_201_CREATED)
async def add_hostel_room(
    building_id: int,
    body: HostelRoomIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage")),
) -> dict[str, Any]:
    b = await require_owned(session, HostelBuilding, building_id, tenant_id)
    r_num = body.room_number.strip().upper()
    dup = (
        await session.execute(
            scoped(select(HostelRoom), HostelRoom, tenant_id).where(
                HostelRoom.building_id == b.id, HostelRoom.room_number == r_num
            )
        )
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Room {r_num} already exists in {b.name}")

    room = HostelRoom(
        tenant_id=tenant_id,
        building_id=b.id,
        room_number=r_num,
        floor_number=body.floor_number,
        room_type=body.room_type.upper(),
        capacity=body.capacity,
        monthly_fee=body.monthly_fee,
        amenities=body.amenities,
        is_active=True,
    )
    session.add(room)
    await session.commit()
    await session.refresh(room)
    return {
        "id": room.id,
        "building_id": room.building_id,
        "room_number": room.room_number,
        "capacity": room.capacity,
        "occupied_beds": 0,
        "available_beds": room.capacity,
        "monthly_fee": room.monthly_fee,
    }


@router.delete("/hostel/rooms/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_hostel_room(
    room_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage")),
) -> None:
    room = await require_owned(session, HostelRoom, room_id, tenant_id)
    has_active = (
        await session.execute(
            scoped(select(HostelAllocation), HostelAllocation, tenant_id).where(
                HostelAllocation.room_id == room.id, HostelAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one_or_none()
    if has_active:
        raise HTTPException(status.HTTP_409_CONFLICT, "Cannot delete room while beds are occupied")
    await session.delete(room)
    await session.commit()


@router.get("/hostel/allocations")
async def list_hostel_allocations(
    status_filter: str | None = Query("ACTIVE"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(HostelAllocation), HostelAllocation, tenant_id).order_by(HostelAllocation.id.desc())
    if status_filter and status_filter.upper() != "ALL":
        stmt = stmt.where(HostelAllocation.status == status_filter.upper())
    allocs = (await session.execute(stmt)).scalars().all()

    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    buildings = {b.id: b for b in (await session.execute(scoped(select(HostelBuilding), HostelBuilding, tenant_id))).scalars().all()}
    rooms = {r.id: r for r in (await session.execute(scoped(select(HostelRoom), HostelRoom, tenant_id))).scalars().all()}

    return [
        {
            "id": a.id,
            "student_id": a.student_id,
            "student_roll_no": students[a.student_id].roll_no if a.student_id in students else None,
            "student_name": students[a.student_id].name if a.student_id in students else None,
            "building_id": a.building_id,
            "building_name": buildings[a.building_id].name if a.building_id in buildings else None,
            "room_id": a.room_id,
            "room_number": rooms[a.room_id].room_number if a.room_id in rooms else None,
            "monthly_fee": rooms[a.room_id].monthly_fee if a.room_id in rooms else 0,
            "bed_number": a.bed_number,
            "mess_plan": a.mess_plan,
            "academic_year": a.academic_year,
            "allocated_date": a.allocated_date.isoformat(),
            "vacated_date": a.vacated_date.isoformat() if a.vacated_date else None,
            "status": a.status,
        }
        for a in allocs
    ]


@router.post("/hostel/allocations", status_code=status.HTTP_201_CREATED)
async def create_hostel_allocation(
    body: HostelAllocateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage")),
) -> dict[str, Any]:
    alloc = await allocate_hostel_bed(
        session, tenant_id, body.student_id, body.room_id, body.bed_number, body.mess_plan, body.academic_year, body.remarks
    )
    return {
        "id": alloc.id,
        "student_id": alloc.student_id,
        "room_id": alloc.room_id,
        "bed_number": alloc.bed_number,
        "mess_plan": alloc.mess_plan,
        "status": alloc.status,
    }


@router.post("/hostel/allocations/{alloc_id}/vacate")
async def vacate_hostel_allocation_endpoint(
    alloc_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage")),
) -> dict[str, Any]:
    alloc = await require_owned(session, HostelAllocation, alloc_id, tenant_id)
    updated = await vacate_hostel_bed(session, alloc)
    return {"id": updated.id, "status": updated.status, "vacated_date": updated.vacated_date.isoformat()}


@router.get("/hostel/gatepasses")
async def list_gatepasses(
    status_filter: str | None = Query("PENDING"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.hostel.manage", "campus.gatepass.approve")),
) -> list[dict[str, Any]]:
    stmt = scoped(select(HostelGatepass), HostelGatepass, tenant_id).order_by(HostelGatepass.id.desc())
    if status_filter and status_filter.upper() != "ALL":
        stmt = stmt.where(HostelGatepass.status == status_filter.upper())
    gps = (await session.execute(stmt)).scalars().all()
    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}

    return [
        {
            "id": g.id,
            "student_id": g.student_id,
            "student_roll_no": students[g.student_id].roll_no if g.student_id in students else None,
            "student_name": students[g.student_id].name if g.student_id in students else None,
            "pass_type": g.pass_type,
            "departure_at": g.departure_at.isoformat(),
            "expected_return_at": g.expected_return_at.isoformat(),
            "actual_return_at": g.actual_return_at.isoformat() if g.actual_return_at else None,
            "destination": g.destination,
            "reason": g.reason,
            "guardian_contact": g.guardian_contact,
            "status": g.status,
            "reviewer_remarks": g.reviewer_remarks,
        }
        for g in gps
    ]


@router.post("/hostel/gatepasses", status_code=status.HTTP_201_CREATED)
async def create_gatepass_endpoint(
    body: GatepassIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("campus.hostel.manage", "campus.services.view_own")),
) -> dict[str, Any]:
    linked_stu_id = getattr(user, "_linked_student_id", None)
    if user_has_permission(user, "campus.hostel.manage"):
        target_stu_id = body.student_id or linked_stu_id
        if not target_stu_id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "student_id is required")
    else:
        if not linked_stu_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "No student linked to your portal account")
        if body.student_id is not None and body.student_id != linked_stu_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot request gatepass for another student")
        target_stu_id = linked_stu_id

    gp = await request_hostel_gatepass(
        session, tenant_id, target_stu_id, body.pass_type, body.departure_at,
        body.expected_return_at, body.destination, body.reason, body.guardian_contact,
    )
    return {
        "id": gp.id,
        "student_id": gp.student_id,
        "pass_type": gp.pass_type,
        "destination": gp.destination,
        "status": gp.status,
    }


@router.post("/hostel/gatepasses/{gp_id}/review")
async def review_gatepass_endpoint(
    gp_id: int,
    body: GatepassReviewIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("campus.hostel.manage", "campus.gatepass.approve")),
) -> dict[str, Any]:
    gp = await require_owned(session, HostelGatepass, gp_id, tenant_id)
    updated = await review_hostel_gatepass(session, gp, user.id, body.decision, body.remarks)
    return {
        "id": updated.id,
        "status": updated.status,
        "actual_return_at": updated.actual_return_at.isoformat() if updated.actual_return_at else None,
        "reviewer_remarks": updated.reviewer_remarks,
    }


# ---------------------------------------------------------------------------
# Transport Fleet, Vehicles, Routes, Ordered Stops & Bus Allocations
# ---------------------------------------------------------------------------
@router.get("/transport/vehicles")
async def list_transport_vehicles(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> list[dict[str, Any]]:
    rows = (
        await session.execute(scoped(select(TransportVehicle), TransportVehicle, tenant_id).order_by(TransportVehicle.bus_code))
    ).scalars().all()
    soon = date.today() + timedelta(days=30)
    return [
        {
            "id": v.id,
            "vehicle_no": v.vehicle_no,
            "bus_code": v.bus_code,
            "vehicle_type": v.vehicle_type,
            "capacity": v.capacity,
            "driver_name": v.driver_name,
            "driver_phone": v.driver_phone,
            "attendant_name": v.attendant_name,
            "attendant_phone": v.attendant_phone,
            "insurance_expiry": v.insurance_expiry.isoformat() if v.insurance_expiry else None,
            "fc_expiry": v.fc_expiry.isoformat() if v.fc_expiry else None,
            "compliance_alert": bool(
                (v.insurance_expiry and v.insurance_expiry <= soon) or (v.fc_expiry and v.fc_expiry <= soon)
            ),
            "gps_tracker_id": v.gps_tracker_id,
            "is_active": v.is_active,
        }
        for v in rows
    ]


@router.post("/transport/vehicles", status_code=status.HTTP_201_CREATED)
async def create_transport_vehicle(
    body: VehicleIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> dict[str, Any]:
    v_no = body.vehicle_no.strip().upper()
    dup = (
        await session.execute(scoped(select(TransportVehicle), TransportVehicle, tenant_id).where(TransportVehicle.vehicle_no == v_no))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Vehicle {v_no} already registered")

    veh = TransportVehicle(
        tenant_id=tenant_id,
        vehicle_no=v_no,
        bus_code=body.bus_code.strip().upper(),
        vehicle_type=body.vehicle_type.upper(),
        capacity=body.capacity,
        driver_name=body.driver_name.strip(),
        driver_phone=body.driver_phone.strip(),
        attendant_name=body.attendant_name,
        attendant_phone=body.attendant_phone,
        insurance_expiry=body.insurance_expiry,
        fc_expiry=body.fc_expiry,
        gps_tracker_id=body.gps_tracker_id,
        is_active=True,
    )
    session.add(veh)
    await session.commit()
    await session.refresh(veh)
    return {"id": veh.id, "vehicle_no": veh.vehicle_no, "bus_code": veh.bus_code, "capacity": veh.capacity}


@router.delete("/transport/vehicles/{veh_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_transport_vehicle(
    veh_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> None:
    veh = await require_owned(session, TransportVehicle, veh_id, tenant_id)
    await session.delete(veh)
    await session.commit()


@router.get("/transport/routes")
async def list_transport_routes(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage", "campus.services.view_own", "campus.hostel.manage")),
) -> list[dict[str, Any]]:
    routes = (
        await session.execute(scoped(select(TransportRoute), TransportRoute, tenant_id).order_by(TransportRoute.route_code))
    ).scalars().all()
    vehicles = {
        v.id: v
        for v in (await session.execute(scoped(select(TransportVehicle), TransportVehicle, tenant_id))).scalars().all()
    }
    active_allocs = (
        await session.execute(
            scoped(select(TransportAllocation), TransportAllocation, tenant_id).where(TransportAllocation.status == "ACTIVE")
        )
    ).scalars().all()
    riders_by_route: dict[int, int] = {}
    for a in active_allocs:
        riders_by_route[a.route_id] = riders_by_route.get(a.route_id, 0) + 1

    out: list[dict[str, Any]] = []
    for r in routes:
        veh = vehicles.get(r.vehicle_id) if r.vehicle_id else None
        out.append({
            "id": r.id,
            "route_code": r.route_code,
            "route_name": r.route_name,
            "vehicle_id": r.vehicle_id,
            "bus_code": veh.bus_code if veh else None,
            "vehicle_no": veh.vehicle_no if veh else None,
            "driver_name": veh.driver_name if veh else None,
            "driver_phone": veh.driver_phone if veh else None,
            "vehicle_capacity": veh.capacity if veh else None,
            "riders_count": riders_by_route.get(r.id, 0),
            "start_point": r.start_point,
            "end_point": r.end_point,
            "term_fee": r.term_fee,
            "stops": [
                {
                    "id": s.id,
                    "stop_order": s.stop_order,
                    "stop_name": s.stop_name,
                    "pickup_time": s.pickup_time,
                    "drop_time": s.drop_time,
                    "stop_fee": s.stop_fee,
                }
                for s in sorted(r.stops or [], key=lambda x: x.stop_order)
            ],
        })
    return out


@router.post("/transport/routes", status_code=status.HTTP_201_CREATED)
async def create_transport_route(
    body: RouteIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> dict[str, Any]:
    r_code = body.route_code.strip().upper()
    dup = (
        await session.execute(scoped(select(TransportRoute), TransportRoute, tenant_id).where(TransportRoute.route_code == r_code))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Route code {r_code} already exists")

    if body.vehicle_id is not None:
        await require_owned(session, TransportVehicle, body.vehicle_id, tenant_id)

    route = TransportRoute(
        tenant_id=tenant_id,
        route_code=r_code,
        route_name=body.route_name.strip(),
        vehicle_id=body.vehicle_id,
        start_point=body.start_point.strip(),
        end_point=body.end_point.strip(),
        term_fee=body.term_fee,
        is_active=True,
    )
    session.add(route)
    await session.flush()

    for idx, st in enumerate(body.stops, start=1):
        session.add(
            TransportStop(
                tenant_id=tenant_id,
                route_id=route.id,
                stop_order=st.stop_order or idx,
                stop_name=st.stop_name.strip(),
                pickup_time=st.pickup_time,
                drop_time=st.drop_time,
                stop_fee=st.stop_fee,
            )
        )

    await session.commit()
    await session.refresh(route)
    return {
        "id": route.id,
        "route_code": route.route_code,
        "route_name": route.route_name,
        "stops": [{"id": s.id, "stop_name": s.stop_name, "stop_order": s.stop_order} for s in (route.stops or [])],
    }


@router.delete("/transport/routes/{route_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_transport_route(
    route_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> None:
    route = await require_owned(session, TransportRoute, route_id, tenant_id)
    has_riders = (
        await session.execute(
            scoped(select(TransportAllocation), TransportAllocation, tenant_id).where(
                TransportAllocation.route_id == route.id, TransportAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one_or_none()
    if has_riders:
        raise HTTPException(status.HTTP_409_CONFLICT, "Cannot delete route with active student riders")
    await session.delete(route)
    await session.commit()


@router.post("/transport/routes/{route_id}/stops", status_code=status.HTTP_201_CREATED)
async def add_transport_stop(
    route_id: int,
    body: StopIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> dict[str, Any]:
    route = await require_owned(session, TransportRoute, route_id, tenant_id)
    stop = TransportStop(
        tenant_id=tenant_id,
        route_id=route.id,
        stop_order=body.stop_order,
        stop_name=body.stop_name.strip(),
        pickup_time=body.pickup_time,
        drop_time=body.drop_time,
        stop_fee=body.stop_fee,
    )
    session.add(stop)
    await session.commit()
    await session.refresh(stop)
    return {
        "id": stop.id,
        "route_id": stop.route_id,
        "stop_order": stop.stop_order,
        "stop_name": stop.stop_name,
        "pickup_time": stop.pickup_time,
        "drop_time": stop.drop_time,
        "stop_fee": stop.stop_fee,
    }


@router.delete("/transport/stops/{stop_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_transport_stop(
    stop_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> None:
    stop = await require_owned(session, TransportStop, stop_id, tenant_id)
    await session.delete(stop)
    await session.commit()


@router.get("/transport/allocations")
async def list_transport_allocations(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> list[dict[str, Any]]:
    allocs = (
        await session.execute(
            scoped(select(TransportAllocation), TransportAllocation, tenant_id)
            .where(TransportAllocation.status == "ACTIVE")
            .order_by(TransportAllocation.id.desc())
        )
    ).scalars().all()

    students = {s.id: s for s in (await session.execute(scoped(select(Student), Student, tenant_id))).scalars().all()}
    routes = {r.id: r for r in (await session.execute(scoped(select(TransportRoute), TransportRoute, tenant_id))).scalars().all()}
    stops = {st.id: st for st in (await session.execute(scoped(select(TransportStop), TransportStop, tenant_id))).scalars().all()}
    vehicles = {v.id: v for v in (await session.execute(scoped(select(TransportVehicle), TransportVehicle, tenant_id))).scalars().all()}

    out: list[dict[str, Any]] = []
    for a in allocs:
        rt = routes.get(a.route_id)
        st = stops.get(a.stop_id)
        veh = vehicles.get(rt.vehicle_id) if rt and rt.vehicle_id else None
        out.append({
            "id": a.id,
            "student_id": a.student_id,
            "student_roll_no": students[a.student_id].roll_no if a.student_id in students else None,
            "student_name": students[a.student_id].name if a.student_id in students else None,
            "route_id": a.route_id,
            "route_code": rt.route_code if rt else None,
            "route_name": rt.route_name if rt else None,
            "bus_code": veh.bus_code if veh else None,
            "stop_id": a.stop_id,
            "stop_name": st.stop_name if st else None,
            "pickup_time": st.pickup_time if st else None,
            "drop_time": st.drop_time if st else None,
            "effective_fee": (st.stop_fee if st and st.stop_fee is not None else (rt.term_fee if rt else 0)),
            "pickup_guardian_name": a.pickup_guardian_name,
            "academic_year": a.academic_year,
            "status": a.status,
        })
    return out


@router.post("/transport/allocations", status_code=status.HTTP_201_CREATED)
async def create_transport_allocation(
    body: TransportAllocateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> dict[str, Any]:
    alloc = await allocate_transport_seat(
        session, tenant_id, body.student_id, body.route_id, body.stop_id,
        body.academic_year, body.pickup_guardian_name,
    )
    return {
        "id": alloc.id,
        "student_id": alloc.student_id,
        "route_id": alloc.route_id,
        "stop_id": alloc.stop_id,
        "status": alloc.status,
    }


@router.delete("/transport/allocations/{alloc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_transport_allocation(
    alloc_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("campus.transport.manage")),
) -> None:
    alloc = await require_owned(session, TransportAllocation, alloc_id, tenant_id)
    alloc.status = "CANCELLED"
    await session.commit()


# ---------------------------------------------------------------------------
# Student / Parent Portal Self-Service View
# ---------------------------------------------------------------------------
@router.get("/my-services")
async def get_my_campus_services(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(
        require_permission("campus.services.view_own", "campus.hostel.manage", "campus.transport.manage")
    ),
) -> dict[str, Any]:
    linked_stu_id = getattr(user, "_linked_student_id", None)
    if not linked_stu_id:
        return {"student_linked": False, "hostel": None, "transport": None, "gatepasses": []}

    stu = await session.get(Student, linked_stu_id)
    h_alloc = (
        await session.execute(
            scoped(select(HostelAllocation), HostelAllocation, tenant_id).where(
                HostelAllocation.student_id == linked_stu_id, HostelAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one_or_none()
    hostel_info = None
    if h_alloc:
        bld = await session.get(HostelBuilding, h_alloc.building_id)
        rm = await session.get(HostelRoom, h_alloc.room_id)
        hostel_info = {
            "allocation_id": h_alloc.id,
            "building_name": bld.name if bld else None,
            "warden_name": bld.warden_name if bld else None,
            "warden_phone": bld.warden_phone if bld else None,
            "room_number": rm.room_number if rm else None,
            "room_type": rm.room_type if rm else None,
            "bed_number": h_alloc.bed_number,
            "mess_plan": h_alloc.mess_plan,
            "monthly_fee": rm.monthly_fee if rm else 0,
        }

    t_alloc = (
        await session.execute(
            scoped(select(TransportAllocation), TransportAllocation, tenant_id).where(
                TransportAllocation.student_id == linked_stu_id, TransportAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one_or_none()
    transport_info = None
    if t_alloc:
        rt = await session.get(TransportRoute, t_alloc.route_id)
        st = await session.get(TransportStop, t_alloc.stop_id)
        veh = await session.get(TransportVehicle, rt.vehicle_id) if rt and rt.vehicle_id else None
        transport_info = {
            "allocation_id": t_alloc.id,
            "route_code": rt.route_code if rt else None,
            "route_name": rt.route_name if rt else None,
            "stop_name": st.stop_name if st else None,
            "pickup_time": st.pickup_time if st else None,
            "drop_time": st.drop_time if st else None,
            "bus_code": veh.bus_code if veh else None,
            "vehicle_no": veh.vehicle_no if veh else None,
            "driver_name": veh.driver_name if veh else None,
            "driver_phone": veh.driver_phone if veh else None,
            "pickup_guardian_name": t_alloc.pickup_guardian_name,
            "effective_fee": (st.stop_fee if st and st.stop_fee is not None else (rt.term_fee if rt else 0)),
        }

    gps = (
        await session.execute(
            scoped(select(HostelGatepass), HostelGatepass, tenant_id)
            .where(HostelGatepass.student_id == linked_stu_id)
            .order_by(HostelGatepass.id.desc())
        )
    ).scalars().all()

    return {
        "student_linked": True,
        "student": {"id": stu.id, "roll_no": stu.roll_no, "name": stu.name} if stu else None,
        "hostel": hostel_info,
        "transport": transport_info,
        "gatepasses": [
            {
                "id": g.id,
                "pass_type": g.pass_type,
                "departure_at": g.departure_at.isoformat(),
                "expected_return_at": g.expected_return_at.isoformat(),
                "destination": g.destination,
                "reason": g.reason,
                "status": g.status,
                "reviewer_remarks": g.reviewer_remarks,
            }
            for g in gps
        ],
    }

