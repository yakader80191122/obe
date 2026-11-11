"""Hostel, Gatepass & Transport Fleet Service Logic (Multi-Tenant B2B SaaS)."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Student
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
from app.tenancy import require_owned, scoped


async def allocate_hostel_bed(
    session: AsyncSession,
    tenant_id: int,
    student_id: int,
    room_id: int,
    bed_number: str | None = None,
    mess_plan: str = "VEG",
    academic_year: str = "2026-2027",
    remarks: str | None = None,
) -> HostelAllocation:
    """Assign a student to a hostel room & bed while enforcing capacity and single-bed rules."""
    stu = await require_owned(session, Student, student_id, tenant_id)
    room = await require_owned(session, HostelRoom, room_id, tenant_id)
    if not room.is_active:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Room {room.room_number} is under maintenance")

    existing_stu = (
        await session.execute(
            scoped(select(HostelAllocation), HostelAllocation, tenant_id).where(
                HostelAllocation.student_id == stu.id,
                HostelAllocation.status == "ACTIVE",
            )
        )
    ).scalar_one_or_none()
    if existing_stu:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Student {stu.roll_no} already has an active hostel bed allocation (Room ID {existing_stu.room_id})",
        )

    occ = (
        await session.execute(
            scoped(select(func.count(HostelAllocation.id)), HostelAllocation, tenant_id).where(
                HostelAllocation.room_id == room.id,
                HostelAllocation.status == "ACTIVE",
            )
        )
    ).scalar_one()
    if occ >= room.capacity:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"Room {room.room_number} is full ({occ}/{room.capacity} beds occupied)",
        )

    alloc = HostelAllocation(
        tenant_id=tenant_id,
        building_id=room.building_id,
        room_id=room.id,
        student_id=stu.id,
        bed_number=bed_number or f"Bed-{occ + 1}",
        mess_plan=mess_plan.upper(),
        academic_year=academic_year,
        allocated_date=date.today(),
        status="ACTIVE",
        remarks=remarks,
    )
    session.add(alloc)
    await session.commit()
    await session.refresh(alloc)
    return alloc


async def vacate_hostel_bed(
    session: AsyncSession, allocation: HostelAllocation
) -> HostelAllocation:
    if allocation.status != "ACTIVE":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Allocation is already vacated")
    allocation.status = "VACATED"
    allocation.vacated_date = date.today()
    await session.commit()
    await session.refresh(allocation)
    return allocation


async def request_hostel_gatepass(
    session: AsyncSession,
    tenant_id: int,
    student_id: int,
    pass_type: str,
    departure_at: datetime,
    expected_return_at: datetime,
    destination: str,
    reason: str,
    guardian_contact: str | None = None,
) -> HostelGatepass:
    stu = await require_owned(session, Student, student_id, tenant_id)
    if expected_return_at < departure_at:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Expected return timestamp cannot precede departure timestamp",
        )

    active_alloc = (
        await session.execute(
            scoped(select(HostelAllocation), HostelAllocation, tenant_id).where(
                HostelAllocation.student_id == stu.id,
                HostelAllocation.status == "ACTIVE",
            )
        )
    ).scalar_one_or_none()
    if active_alloc is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"Student {stu.roll_no} does not have an active hostel room allocation",
        )

    gp = HostelGatepass(
        tenant_id=tenant_id,
        student_id=stu.id,
        allocation_id=active_alloc.id,
        pass_type=pass_type.upper(),
        departure_at=departure_at,
        expected_return_at=expected_return_at,
        destination=destination.strip(),
        reason=reason.strip(),
        guardian_contact=guardian_contact,
        status="PENDING",
    )
    session.add(gp)
    await session.commit()
    await session.refresh(gp)
    return gp


async def review_hostel_gatepass(
    session: AsyncSession,
    gatepass: HostelGatepass,
    reviewer_id: int,
    decision: str,
    remarks: str | None = None,
) -> HostelGatepass:
    dec = decision.upper().strip()
    if dec in ("APPROVED", "REJECTED"):
        if gatepass.status != "PENDING":
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                f"Gatepass is already {gatepass.status}",
            )
        gatepass.status = dec
        gatepass.reviewed_by_id = reviewer_id
        gatepass.reviewer_remarks = remarks
    elif dec == "RETURNED":
        if gatepass.status != "APPROVED":
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "Only APPROVED gatepasses can be marked RETURNED",
            )
        gatepass.status = "RETURNED"
        gatepass.actual_return_at = datetime.now(timezone.utc)
        if remarks:
            gatepass.reviewer_remarks = remarks
    else:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "decision must be APPROVED, REJECTED, or RETURNED",
        )

    await session.commit()
    await session.refresh(gatepass)
    return gatepass


async def allocate_transport_seat(
    session: AsyncSession,
    tenant_id: int,
    student_id: int,
    route_id: int,
    stop_id: int,
    academic_year: str = "2026-2027",
    pickup_guardian_name: str | None = None,
) -> TransportAllocation:
    stu = await require_owned(session, Student, student_id, tenant_id)
    route = await require_owned(session, TransportRoute, route_id, tenant_id)
    stop = await require_owned(session, TransportStop, stop_id, tenant_id)

    if stop.route_id != route.id:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"Stop '{stop.stop_name}' does not belong to route {route.route_code}",
        )

    dup = (
        await session.execute(
            scoped(select(TransportAllocation), TransportAllocation, tenant_id).where(
                TransportAllocation.student_id == stu.id,
                TransportAllocation.academic_year == academic_year,
                TransportAllocation.status == "ACTIVE",
            )
        )
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Student {stu.roll_no} already has an active bus assignment for {academic_year}",
        )

    if route.vehicle_id is not None:
        veh = await require_owned(session, TransportVehicle, route.vehicle_id, tenant_id)
        riders_on_vehicle = (
            await session.execute(
                select(func.count(TransportAllocation.id))
                .join(TransportRoute, TransportRoute.id == TransportAllocation.route_id)
                .where(
                    TransportAllocation.tenant_id == tenant_id,
                    TransportAllocation.academic_year == academic_year,
                    TransportAllocation.status == "ACTIVE",
                    TransportRoute.vehicle_id == veh.id,
                )
            )
        ).scalar_one()
        if riders_on_vehicle >= veh.capacity:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                f"Vehicle {veh.bus_code} ({veh.vehicle_no}) is full ({riders_on_vehicle}/{veh.capacity} seats taken)",
            )

    alloc = TransportAllocation(
        tenant_id=tenant_id,
        student_id=stu.id,
        route_id=route.id,
        stop_id=stop.id,
        academic_year=academic_year,
        pickup_guardian_name=pickup_guardian_name,
        allocated_date=date.today(),
        status="ACTIVE",
    )
    session.add(alloc)
    await session.commit()
    await session.refresh(alloc)
    return alloc


async def get_campus_services_analytics(session: AsyncSession, tenant_id: int) -> dict[str, Any]:
    total_buildings = (
        await session.execute(scoped(select(func.count(HostelBuilding.id)), HostelBuilding, tenant_id))
    ).scalar_one()
    rooms = (
        await session.execute(
            scoped(select(HostelRoom), HostelRoom, tenant_id).where(HostelRoom.is_active.is_(True))
        )
    ).scalars().all()
    total_beds = sum(r.capacity for r in rooms)
    occupied_beds = (
        await session.execute(
            scoped(select(func.count(HostelAllocation.id)), HostelAllocation, tenant_id).where(
                HostelAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one()
    pending_gatepasses = (
        await session.execute(
            scoped(select(func.count(HostelGatepass.id)), HostelGatepass, tenant_id).where(
                HostelGatepass.status == "PENDING"
            )
        )
    ).scalar_one()

    vehicles = (
        await session.execute(
            scoped(select(TransportVehicle), TransportVehicle, tenant_id).where(TransportVehicle.is_active.is_(True))
        )
    ).scalars().all()
    total_routes = (
        await session.execute(
            scoped(select(func.count(TransportRoute.id)), TransportRoute, tenant_id).where(TransportRoute.is_active.is_(True))
        )
    ).scalar_one()
    active_riders = (
        await session.execute(
            scoped(select(func.count(TransportAllocation.id)), TransportAllocation, tenant_id).where(
                TransportAllocation.status == "ACTIVE"
            )
        )
    ).scalar_one()

    soon = date.today() + timedelta(days=30)
    expiring_vehicles = sum(
        1
        for v in vehicles
        if (v.insurance_expiry and v.insurance_expiry <= soon) or (v.fc_expiry and v.fc_expiry <= soon)
    )

    occupancy_pct = round((occupied_beds / total_beds) * 100.0, 1) if total_beds > 0 else 0.0
    return {
        "hostel_buildings": total_buildings,
        "total_beds": total_beds,
        "occupied_beds": occupied_beds,
        "occupancy_pct": occupancy_pct,
        "pending_gatepasses": pending_gatepasses,
        "total_vehicles": len(vehicles),
        "total_routes": total_routes,
        "active_riders": active_riders,
        "expiring_vehicles_30d": expiring_vehicles,
    }

