"""Placement & Career Progression Router (Multi-Tenant B2B SaaS).

Endpoints for NBA Criterion 4 (Student Performance & Progression):
1. GET /placements/companies - List corporate recruiters
2. POST /placements/companies - Register recruiter profile
3. GET /placements/drives - List recruitment drives
4. POST /placements/drives - Create recruitment drive
5. GET /placements/offers - List student placement & internship offers
6. POST /placements/offers - Record a student job/internship offer
7. DELETE /placements/offers/{id} - Remove an offer record
8. GET /placements/progressions - List Higher Studies & Entrepreneurship records
9. POST /placements/progressions - Record Higher Studies / Startup venture
10. DELETE /placements/progressions/{id} - Remove progression record
11. GET /placements/analytics - Comprehensive NBA Criterion 4 Analytics & KPI summary
"""
from __future__ import annotations

from datetime import date
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Student, User
from app.models.placements import (
    Company, DriveType, OfferStatus, OfferType, PlacementDrive, ProgressionType,
    StudentPlacementOffer, StudentProgression,
)
from app.services.placements import calculate_placement_analytics
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(prefix="/placements", tags=["placements"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY, perm="placements.manage")
_admin = require_roles(Role.IQAC, Role.HOD, perm="placements.manage")


class CompanyCreateIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    industry: str = Field("Information Technology", max_length=100)
    website: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None


class PlacementDriveCreateIn(BaseModel):
    company_id: int
    title: str = Field(..., min_length=1, max_length=255)
    academic_year: str = Field("2026-2027", max_length=50)
    drive_date: date
    drive_type: DriveType = DriveType.ON_CAMPUS
    job_role: str = Field(..., min_length=1, max_length=150)
    ctc_lpa: float = Field(0.0, ge=0.0)
    min_cgpa: float = Field(6.0, ge=0.0, le=10.0)
    eligible_departments: str | None = None
    description: str | None = None


class StudentOfferCreateIn(BaseModel):
    student_id: int
    company_id: int
    drive_id: int | None = None
    academic_year: str = Field("2026-2027", max_length=50)
    offer_type: OfferType = OfferType.PLACEMENT
    job_role: str = Field(..., min_length=1, max_length=150)
    ctc_lpa: float = Field(..., ge=0.0)
    offer_date: date
    offer_letter_url: str | None = None
    status: OfferStatus = OfferStatus.ACCEPTED


class ProgressionCreateIn(BaseModel):
    student_id: int
    academic_year: str = Field("2026-2027", max_length=50)
    progression_type: ProgressionType = ProgressionType.HIGHER_STUDIES
    institution_or_startup: str = Field(..., min_length=1, max_length=255)
    program_or_sector: str = Field(..., min_length=1, max_length=255)
    exam_qualified: str | None = None
    proof_url: str | None = None
    remarks: str | None = None


# ==========================================
# 1. COMPANIES & RECRUITERS
# ==========================================
@router.get("/companies")
async def list_companies(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """List corporate recruiter directory."""
    stmt = scoped(select(Company), Company, tenant_id).order_by(Company.name)
    companies = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "industry": c.industry,
            "website": c.website,
            "contact_email": c.contact_email,
            "contact_phone": c.contact_phone,
        }
        for c in companies
    ]


@router.post("/companies", status_code=status.HTTP_201_CREATED)
async def create_company(
    body: CompanyCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_admin),
):
    """Register a new corporate recruiter partner."""
    existing = (await session.execute(
        scoped(select(Company), Company, tenant_id).where(Company.name == body.name.strip())
    )).scalar_one_or_none()

    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Company '{body.name}' already registered")

    comp = Company(
        tenant_id=tenant_id,
        name=body.name.strip(),
        industry=body.industry.strip(),
        website=body.website.strip() if body.website else None,
        contact_email=body.contact_email.strip() if body.contact_email else None,
        contact_phone=body.contact_phone.strip() if body.contact_phone else None,
    )
    session.add(comp)
    await session.commit()
    await session.refresh(comp)
    return {"id": comp.id, "name": comp.name, "industry": comp.industry}


# ==========================================
# 2. PLACEMENT DRIVES
# ==========================================
@router.get("/drives")
async def list_placement_drives(
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """List recruitment drives organized for students."""
    stmt = scoped(select(PlacementDrive), PlacementDrive, tenant_id).where(
        PlacementDrive.academic_year == academic_year
    ).order_by(PlacementDrive.drive_date.desc())
    drives = (await session.execute(stmt)).scalars().all()

    # Pre-fetch companies
    comp_ids = list({d.company_id for d in drives})
    comp_stmt = scoped(select(Company), Company, tenant_id).where(Company.id.in_(comp_ids))
    comps = (await session.execute(comp_stmt)).scalars().all() if comp_ids else []
    comp_map = {c.id: c.name for c in comps}

    return [
        {
            "id": d.id,
            "company_id": d.company_id,
            "company_name": comp_map.get(d.company_id, "Unknown"),
            "title": d.title,
            "academic_year": d.academic_year,
            "drive_date": d.drive_date.isoformat(),
            "drive_type": d.drive_type.value if hasattr(d.drive_type, "value") else str(d.drive_type),
            "job_role": d.job_role,
            "ctc_lpa": d.ctc_lpa,
            "min_cgpa": d.min_cgpa,
            "eligible_departments": d.eligible_departments,
            "description": d.description,
        }
        for d in drives
    ]


@router.post("/drives", status_code=status.HTTP_201_CREATED)
async def create_placement_drive(
    body: PlacementDriveCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_admin),
):
    """Organize a recruitment drive."""
    await require_owned(session, Company, body.company_id, tenant_id)

    drive = PlacementDrive(
        tenant_id=tenant_id,
        company_id=body.company_id,
        title=body.title.strip(),
        academic_year=body.academic_year,
        drive_date=body.drive_date,
        drive_type=body.drive_type,
        job_role=body.job_role.strip(),
        ctc_lpa=body.ctc_lpa,
        min_cgpa=body.min_cgpa,
        eligible_departments=body.eligible_departments.strip() if body.eligible_departments else None,
        description=body.description.strip() if body.description else None,
    )
    session.add(drive)
    await session.commit()
    await session.refresh(drive)
    return {"id": drive.id, "title": drive.title, "drive_date": drive.drive_date.isoformat()}


# ==========================================
# 3. STUDENT PLACEMENT & INTERNSHIP OFFERS
# ==========================================
@router.get("/offers")
async def list_placement_offers(
    academic_year: str = Query("2026-2027"),
    offer_type: OfferType | None = Query(None),
    student_id: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """List job and internship offers."""
    stmt = scoped(select(StudentPlacementOffer), StudentPlacementOffer, tenant_id).where(
        StudentPlacementOffer.academic_year == academic_year
    )
    if offer_type:
        stmt = stmt.where(StudentPlacementOffer.offer_type == offer_type)
    if student_id:
        stmt = stmt.where(StudentPlacementOffer.student_id == student_id)

    stmt = stmt.order_by(StudentPlacementOffer.offer_date.desc())
    offers = (await session.execute(stmt)).scalars().all()

    # Pre-fetch students & companies
    st_ids = list({o.student_id for o in offers})
    comp_ids = list({o.company_id for o in offers})

    st_stmt = scoped(select(Student), Student, tenant_id).where(Student.id.in_(st_ids))
    sts = (await session.execute(st_stmt)).scalars().all() if st_ids else []
    st_map = {s.id: s for s in sts}

    comp_stmt = scoped(select(Company), Company, tenant_id).where(Company.id.in_(comp_ids))
    comps = (await session.execute(comp_stmt)).scalars().all() if comp_ids else []
    comp_map = {c.id: c.name for c in comps}

    return [
        {
            "id": o.id,
            "student_id": o.student_id,
            "roll_no": st_map[o.student_id].roll_no if o.student_id in st_map else "Unknown",
            "student_name": st_map[o.student_id].name if o.student_id in st_map else "Unknown",
            "company_id": o.company_id,
            "company_name": comp_map.get(o.company_id, "Unknown"),
            "drive_id": o.drive_id,
            "academic_year": o.academic_year,
            "offer_type": o.offer_type.value if hasattr(o.offer_type, "value") else str(o.offer_type),
            "job_role": o.job_role,
            "ctc_lpa": o.ctc_lpa,
            "offer_date": o.offer_date.isoformat(),
            "offer_letter_url": o.offer_letter_url,
            "status": o.status.value if hasattr(o.status, "value") else str(o.status),
        }
        for o in offers
    ]


@router.post("/offers", status_code=status.HTTP_201_CREATED)
async def create_placement_offer(
    body: StudentOfferCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Record an official job or internship offer for a student."""
    st = await require_owned(session, Student, body.student_id, tenant_id)
    comp = await require_owned(session, Company, body.company_id, tenant_id)
    if body.drive_id:
        await require_owned(session, PlacementDrive, body.drive_id, tenant_id)

    offer = StudentPlacementOffer(
        tenant_id=tenant_id,
        student_id=body.student_id,
        company_id=body.company_id,
        drive_id=body.drive_id,
        academic_year=body.academic_year,
        offer_type=body.offer_type,
        job_role=body.job_role.strip(),
        ctc_lpa=body.ctc_lpa,
        offer_date=body.offer_date,
        offer_letter_url=body.offer_letter_url.strip() if body.offer_letter_url else None,
        status=body.status,
    )
    session.add(offer)
    await session.commit()
    await session.refresh(offer)

    return {
        "id": offer.id,
        "student_id": offer.student_id,
        "roll_no": st.roll_no,
        "company_name": comp.name,
        "ctc_lpa": offer.ctc_lpa,
        "offer_type": offer.offer_type.value if hasattr(offer.offer_type, "value") else str(offer.offer_type),
    }


@router.delete("/offers/{offer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_placement_offer(
    offer_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Delete a placement offer record."""
    offer = await require_owned(session, StudentPlacementOffer, offer_id, tenant_id)
    await session.delete(offer)
    await session.commit()
    return None


# ==========================================
# 4. HIGHER STUDIES & ENTREPRENEURSHIP
# ==========================================
@router.get("/progressions")
async def list_progressions(
    academic_year: str = Query("2026-2027"),
    progression_type: ProgressionType | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """List higher studies admissions and entrepreneurial ventures."""
    stmt = scoped(select(StudentProgression), StudentProgression, tenant_id).where(
        StudentProgression.academic_year == academic_year
    )
    if progression_type:
        stmt = stmt.where(StudentProgression.progression_type == progression_type)

    stmt = stmt.order_by(StudentProgression.created_at.desc())
    progressions = (await session.execute(stmt)).scalars().all()

    st_ids = list({p.student_id for p in progressions})
    st_stmt = scoped(select(Student), Student, tenant_id).where(Student.id.in_(st_ids))
    sts = (await session.execute(st_stmt)).scalars().all() if st_ids else []
    st_map = {s.id: s for s in sts}

    return [
        {
            "id": p.id,
            "student_id": p.student_id,
            "roll_no": st_map[p.student_id].roll_no if p.student_id in st_map else "Unknown",
            "student_name": st_map[p.student_id].name if p.student_id in st_map else "Unknown",
            "academic_year": p.academic_year,
            "progression_type": p.progression_type.value if hasattr(p.progression_type, "value") else str(p.progression_type),
            "institution_or_startup": p.institution_or_startup,
            "program_or_sector": p.program_or_sector,
            "exam_qualified": p.exam_qualified,
            "proof_url": p.proof_url,
            "remarks": p.remarks,
        }
        for p in progressions
    ]


@router.post("/progressions", status_code=status.HTTP_201_CREATED)
async def create_progression(
    body: ProgressionCreateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Record student progression to Higher Studies or Entrepreneurship."""
    st = await require_owned(session, Student, body.student_id, tenant_id)

    prog = StudentProgression(
        tenant_id=tenant_id,
        student_id=body.student_id,
        academic_year=body.academic_year,
        progression_type=body.progression_type,
        institution_or_startup=body.institution_or_startup.strip(),
        program_or_sector=body.program_or_sector.strip(),
        exam_qualified=body.exam_qualified.strip() if body.exam_qualified else None,
        proof_url=body.proof_url.strip() if body.proof_url else None,
        remarks=body.remarks.strip() if body.remarks else None,
    )
    session.add(prog)
    await session.commit()
    await session.refresh(prog)

    return {
        "id": prog.id,
        "student_id": prog.student_id,
        "roll_no": st.roll_no,
        "progression_type": prog.progression_type.value if hasattr(prog.progression_type, "value") else str(prog.progression_type),
        "institution_or_startup": prog.institution_or_startup,
    }


@router.delete("/progressions/{progression_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_progression(
    progression_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Delete a progression record."""
    prog = await require_owned(session, StudentProgression, progression_id, tenant_id)
    await session.delete(prog)
    await session.commit()
    return None


# ==========================================
# 5. NBA CRITERION 4 ANALYTICS
# ==========================================
@router.get("/analytics")
async def get_placement_analytics(
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Comprehensive NBA Criterion 4 student career progression metrics."""
    return await calculate_placement_analytics(
        session=session,
        tenant_id=tenant_id,
        academic_year=academic_year,
    )
