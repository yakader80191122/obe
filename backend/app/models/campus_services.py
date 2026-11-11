"""Hostel, Mess, Transport Fleet & Gatepass Models (Multi-Tenant B2B SaaS).

Dynamic across K-12 Schools and Colleges/Universities:
- Schools: Focus on Transport Fleet (Vehicles, Insurance/FC alerts, Drivers, Routes, Ordered Stops,
  Guardian Pickup tracking) + optional Residential Boarding Hostel blocks.
- Colleges/Universities: Full Hostel Blocks, Rooms & Bed Capacity Allotments, Mess Plans,
  Student Gatepass/Outing Approval workflow, and Campus Shuttle / Bus Routes.
"""
from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TenantMixin, TimestampMixin


class HostelBuilding(Base, TenantMixin, TimestampMixin):
    """Hostel block (Boys / Girls / Co-Ed / Residential Dormitory)."""
    __tablename__ = "campus_hostel_buildings"
    __table_args__ = (UniqueConstraint("tenant_id", "code", name="uq_hostel_building_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), index=True)
    name: Mapped[str] = mapped_column(String(150))
    # BOYS | GIRLS | CO_ED | STAFF
    gender_type: Mapped[str] = mapped_column(String(20), default="BOYS")
    total_floors: Mapped[int] = mapped_column(Integer, default=3)
    warden_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    warden_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    rooms: Mapped[list["HostelRoom"]] = relationship(
        "HostelRoom", back_populates="building", cascade="all, delete-orphan", lazy="selectin"
    )


class HostelRoom(Base, TenantMixin, TimestampMixin):
    """Individual hostel room with capacity & monthly fee."""
    __tablename__ = "campus_hostel_rooms"
    __table_args__ = (
        UniqueConstraint("tenant_id", "building_id", "room_number", name="uq_hostel_room_number"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    building_id: Mapped[int] = mapped_column(
        ForeignKey("campus_hostel_buildings.id", ondelete="CASCADE"), index=True
    )
    room_number: Mapped[str] = mapped_column(String(40))
    floor_number: Mapped[int] = mapped_column(Integer, default=1)
    # NON_AC_4SHARING | NON_AC_2SHARING | AC_2SHARING | SINGLE_AC | DORMITORY
    room_type: Mapped[str] = mapped_column(String(40), default="NON_AC_4SHARING")
    capacity: Mapped[int] = mapped_column(Integer, default=4)
    monthly_fee: Mapped[float] = mapped_column(Float, default=5500.0)
    amenities: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    building: Mapped["HostelBuilding"] = relationship("HostelBuilding", back_populates="rooms")


class HostelAllocation(Base, TenantMixin, TimestampMixin):
    """Student bed assignment & mess plan subscription."""
    __tablename__ = "campus_hostel_allocations"

    id: Mapped[int] = mapped_column(primary_key=True)
    building_id: Mapped[int] = mapped_column(
        ForeignKey("campus_hostel_buildings.id", ondelete="CASCADE"), index=True
    )
    room_id: Mapped[int] = mapped_column(
        ForeignKey("campus_hostel_rooms.id", ondelete="CASCADE"), index=True
    )
    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    bed_number: Mapped[str | None] = mapped_column(String(30), nullable=True)
    # VEG | NON_VEG | JAIN | NONE
    mess_plan: Mapped[str] = mapped_column(String(30), default="VEG")
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027", index=True)
    allocated_date: Mapped[date] = mapped_column(Date)
    vacated_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", index=True)  # ACTIVE | VACATED
    remarks: Mapped[str | None] = mapped_column(String(255), nullable=True)


class HostelGatepass(Base, TenantMixin, TimestampMixin):
    """Hostel outing / weekend home / medical leave gatepass workflow."""
    __tablename__ = "campus_hostel_gatepasses"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    allocation_id: Mapped[int | None] = mapped_column(
        ForeignKey("campus_hostel_allocations.id", ondelete="SET NULL"), nullable=True
    )
    # HOME_WEEKEND | DAY_OUTING | MEDICAL | VACATION
    pass_type: Mapped[str] = mapped_column(String(30), default="HOME_WEEKEND")
    departure_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expected_return_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    actual_return_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    destination: Mapped[str] = mapped_column(String(150))
    reason: Mapped[str] = mapped_column(Text)
    guardian_contact: Mapped[str | None] = mapped_column(String(60), nullable=True)
    # PENDING | APPROVED | REJECTED | RETURNED
    status: Mapped[str] = mapped_column(String(20), default="PENDING", index=True)
    reviewed_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewer_remarks: Mapped[str | None] = mapped_column(String(255), nullable=True)


class TransportVehicle(Base, TenantMixin, TimestampMixin):
    """Campus bus / van / shuttle with driver & statutory document expiry tracking."""
    __tablename__ = "campus_transport_vehicles"
    __table_args__ = (UniqueConstraint("tenant_id", "vehicle_no", name="uq_transport_vehicle_no"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    vehicle_no: Mapped[str] = mapped_column(String(40), index=True)
    bus_code: Mapped[str] = mapped_column(String(30))
    # SCHOOL_BUS | MINI_BUS | SHUTTLE_VAN | AC_COACH
    vehicle_type: Mapped[str] = mapped_column(String(30), default="SCHOOL_BUS")
    capacity: Mapped[int] = mapped_column(Integer, default=45)
    driver_name: Mapped[str] = mapped_column(String(120))
    driver_phone: Mapped[str] = mapped_column(String(40))
    attendant_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    attendant_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    insurance_expiry: Mapped[date | None] = mapped_column(Date, nullable=True)
    fc_expiry: Mapped[date | None] = mapped_column(Date, nullable=True)
    gps_tracker_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class TransportRoute(Base, TenantMixin, TimestampMixin):
    """Bus route mapped to a vehicle with ordered stops."""
    __tablename__ = "campus_transport_routes"
    __table_args__ = (UniqueConstraint("tenant_id", "route_code", name="uq_transport_route_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    route_code: Mapped[str] = mapped_column(String(30), index=True)
    route_name: Mapped[str] = mapped_column(String(180))
    vehicle_id: Mapped[int | None] = mapped_column(
        ForeignKey("campus_transport_vehicles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    start_point: Mapped[str] = mapped_column(String(120))
    end_point: Mapped[str] = mapped_column(String(120))
    term_fee: Mapped[float] = mapped_column(Float, default=9000.0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    stops: Mapped[list["TransportStop"]] = relationship(
        "TransportStop",
        back_populates="route",
        cascade="all, delete-orphan",
        order_by="TransportStop.stop_order",
        lazy="selectin",
    )


class TransportStop(Base, TenantMixin, TimestampMixin):
    """Pickup/drop stop along a TransportRoute."""
    __tablename__ = "campus_transport_stops"

    id: Mapped[int] = mapped_column(primary_key=True)
    route_id: Mapped[int] = mapped_column(
        ForeignKey("campus_transport_routes.id", ondelete="CASCADE"), index=True
    )
    stop_order: Mapped[int] = mapped_column(Integer, default=1)
    stop_name: Mapped[str] = mapped_column(String(150))
    pickup_time: Mapped[str] = mapped_column(String(30), default="07:30 AM")
    drop_time: Mapped[str] = mapped_column(String(30), default="04:15 PM")
    stop_fee: Mapped[float | None] = mapped_column(Float, nullable=True)

    route: Mapped["TransportRoute"] = relationship("TransportRoute", back_populates="stops")


class TransportAllocation(Base, TenantMixin, TimestampMixin):
    """Student bus route & boarding stop assignment."""
    __tablename__ = "campus_transport_allocations"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), index=True
    )
    route_id: Mapped[int] = mapped_column(
        ForeignKey("campus_transport_routes.id", ondelete="CASCADE"), index=True
    )
    stop_id: Mapped[int] = mapped_column(
        ForeignKey("campus_transport_stops.id", ondelete="CASCADE"), index=True
    )
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027", index=True)
    pickup_guardian_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    allocated_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", index=True)  # ACTIVE | CANCELLED

