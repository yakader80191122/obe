"""Alumni Network, Events, Contributions & OBE Survey Outreach Router (Multi-Tenant B2B SaaS).

Dynamic RBAC & NAAC Criterion 5.4 Reporting:
- Analytics & NAAC Export: GET /alumni/analytics, GET /alumni/naac-54.xlsx
- Directory & Graduated Cohort Sync: GET/POST/PUT/DELETE /alumni/profiles, POST /alumni/migrate-cohort
- Events & RSVPs: GET/POST/DELETE /alumni/events, POST /alumni/events/{id}/rsvp
- Contributions Ledger: GET/POST/DELETE /alumni/contributions
- Direct OBE Survey Auto-Link: GET /alumni/obe-surveys
"""
from __future__ import annotations

import io
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import SurveyKind
from app.models import College, Survey, SurveyResponse, User
from app.models.alumni import (
    AlumniContribution,
    AlumniEvent,
    AlumniProfile,
)
from app.services.alumni import (
    build_naac_metric_54_excel_bytes,
    get_alumni_analytics,
    migrate_cohort_to_alumni,
    rsvp_alumni_event,
)
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped

router = APIRouter(prefix="/alumni", tags=["alumni"])

_READ_PERMS = ("alumni.manage", "alumni.view", "alumni.directory.manage", "alumni.events.manage", "alumni.contributions.manage")
_WRITE_PERMS = ("alumni.manage", "alumni.directory.manage", "alumni.events.manage", "alumni.contributions.manage")


class AlumniProfileIn(BaseModel):
    roll_no: str | None = None
    full_name: str = Field(..., min_length=2, max_length=160)
    email: str | None = None
    phone: str | None = None
    graduation_year: int = Field(2025, ge=1950, le=2100)
    program_or_grade: str | None = None
    chapter: str | None = None
    current_company: str | None = None
    designation: str | None = None
    higher_studies: str | None = None
    city: str | None = None
    linkedin_url: str | None = None
    is_mentor_volunteer: bool = False
    referral_open: bool = False
    is_verified: bool = True


class CohortMigrateIn(BaseModel):
    regulation_id: int
    graduation_year: int = Field(2026, ge=1950, le=2100)
    chapter: str | None = None


class AlumniEventIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=220)
    event_type: str = Field("ANNUAL_MEET")
    event_date: date
    location_or_link: str = Field(..., min_length=2, max_length=255)
    chapter: str | None = None
    speaker_alumni_id: int | None = None
    description: str | None = None
    status: str = Field("UPCOMING")


class RsvpIn(BaseModel):
    alumni_id: int
    rsvp_status: str = Field("GOING")
    notes: str | None = None


class ContributionIn(BaseModel):
    alumni_id: int
    contribution_type: str = Field("FINANCIAL_ENDOWMENT")
    title: str = Field(..., min_length=2, max_length=220)
    amount_value: float = Field(0.0, ge=0.0)
    contribution_date: date | None = None
    academic_year: str = Field("2026-2027")
    remarks: str | None = None


@router.get("/analytics")
async def get_alumni_analytics_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> dict[str, Any]:
    return await get_alumni_analytics(session, tenant_id)


# ---------------------------------------------------------------------------
# Profiles & Cohort Graduation Sync
# ---------------------------------------------------------------------------
@router.get("/profiles")
async def list_alumni_profiles(
    search: str | None = Query(None),
    graduation_year: int | None = Query(None),
    chapter: str | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> list[dict[str, Any]]:
    stmt = scoped(select(AlumniProfile), AlumniProfile, tenant_id).order_by(
        AlumniProfile.graduation_year.desc(), AlumniProfile.full_name
    )
    if graduation_year:
        stmt = stmt.where(AlumniProfile.graduation_year == graduation_year)
    if chapter:
        stmt = stmt.where(AlumniProfile.chapter == chapter)
    rows = (await session.execute(stmt)).scalars().all()

    if search and search.strip():
        q = search.strip().lower()
        rows = [
            p for p in rows
            if q in p.full_name.lower()
            or q in (p.current_company or "").lower()
            or q in (p.city or "").lower()
            or q in (p.roll_no or "").lower()
        ]

    return [
        {
            "id": p.id,
            "student_id": p.student_id,
            "roll_no": p.roll_no,
            "full_name": p.full_name,
            "email": p.email,
            "phone": p.phone,
            "graduation_year": p.graduation_year,
            "program_or_grade": p.program_or_grade,
            "chapter": p.chapter,
            "current_company": p.current_company,
            "designation": p.designation,
            "higher_studies": p.higher_studies,
            "city": p.city,
            "linkedin_url": p.linkedin_url,
            "is_mentor_volunteer": p.is_mentor_volunteer,
            "referral_open": p.referral_open,
            "is_verified": p.is_verified,
        }
        for p in rows
    ]


@router.post("/profiles", status_code=status.HTTP_201_CREATED)
async def create_alumni_profile(
    body: AlumniProfileIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_WRITE_PERMS)),
) -> dict[str, Any]:
    prof = AlumniProfile(
        tenant_id=tenant_id,
        roll_no=body.roll_no,
        full_name=body.full_name.strip(),
        email=body.email,
        phone=body.phone,
        graduation_year=body.graduation_year,
        program_or_grade=body.program_or_grade,
        chapter=body.chapter,
        current_company=body.current_company,
        designation=body.designation,
        higher_studies=body.higher_studies,
        city=body.city,
        linkedin_url=body.linkedin_url,
        is_mentor_volunteer=body.is_mentor_volunteer,
        referral_open=body.referral_open,
        is_verified=body.is_verified,
    )
    session.add(prof)
    await session.commit()
    await session.refresh(prof)
    return {"id": prof.id, "full_name": prof.full_name, "graduation_year": prof.graduation_year}


@router.put("/profiles/{prof_id}")
async def update_alumni_profile(
    prof_id: int,
    body: AlumniProfileIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_WRITE_PERMS)),
) -> dict[str, Any]:
    prof = await require_owned(session, AlumniProfile, prof_id, tenant_id)
    prof.roll_no = body.roll_no
    prof.full_name = body.full_name.strip()
    prof.email = body.email
    prof.phone = body.phone
    prof.graduation_year = body.graduation_year
    prof.program_or_grade = body.program_or_grade
    prof.chapter = body.chapter
    prof.current_company = body.current_company
    prof.designation = body.designation
    prof.higher_studies = body.higher_studies
    prof.city = body.city
    prof.linkedin_url = body.linkedin_url
    prof.is_mentor_volunteer = body.is_mentor_volunteer
    prof.referral_open = body.referral_open
    prof.is_verified = body.is_verified
    await session.commit()
    return {"id": prof.id, "full_name": prof.full_name}


@router.delete("/profiles/{prof_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_alumni_profile(
    prof_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_WRITE_PERMS)),
) -> None:
    prof = await require_owned(session, AlumniProfile, prof_id, tenant_id)
    await session.delete(prof)
    await session.commit()


@router.post("/migrate-cohort")
async def migrate_cohort_endpoint(
    body: CohortMigrateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("alumni.manage", "alumni.directory.manage")),
) -> dict[str, Any]:
    return await migrate_cohort_to_alumni(
        session, tenant_id, body.regulation_id, body.graduation_year, body.chapter
    )


# ---------------------------------------------------------------------------
# Events & RSVPs
# ---------------------------------------------------------------------------
@router.get("/events")
async def list_alumni_events(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> list[dict[str, Any]]:
    rows = (
        await session.execute(scoped(select(AlumniEvent), AlumniEvent, tenant_id).order_by(AlumniEvent.event_date.desc()))
    ).scalars().all()
    profiles = {p.id: p for p in (await session.execute(scoped(select(AlumniProfile), AlumniProfile, tenant_id))).scalars().all()}
    return [
        {
            "id": e.id,
            "title": e.title,
            "event_type": e.event_type,
            "event_date": e.event_date.isoformat(),
            "location_or_link": e.location_or_link,
            "chapter": e.chapter,
            "speaker_alumni_id": e.speaker_alumni_id,
            "speaker_name": profiles[e.speaker_alumni_id].full_name if e.speaker_alumni_id in profiles else None,
            "description": e.description,
            "status": e.status,
            "rsvp_count": len(e.registrations or []),
            "attendees": [
                {
                    "alumni_id": r.alumni_id,
                    "alumni_name": profiles[r.alumni_id].full_name if r.alumni_id in profiles else "Alumnus",
                    "rsvp_status": r.rsvp_status,
                }
                for r in (e.registrations or [])
            ],
        }
        for e in rows
    ]


@router.post("/events", status_code=status.HTTP_201_CREATED)
async def create_alumni_event(
    body: AlumniEventIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_WRITE_PERMS)),
) -> dict[str, Any]:
    if body.speaker_alumni_id is not None:
        await require_owned(session, AlumniProfile, body.speaker_alumni_id, tenant_id)
    ev = AlumniEvent(
        tenant_id=tenant_id,
        title=body.title.strip(),
        event_type=body.event_type.upper(),
        event_date=body.event_date,
        location_or_link=body.location_or_link.strip(),
        chapter=body.chapter,
        speaker_alumni_id=body.speaker_alumni_id,
        description=body.description,
        status=body.status.upper(),
    )
    session.add(ev)
    await session.commit()
    await session.refresh(ev)
    return {"id": ev.id, "title": ev.title, "event_date": ev.event_date.isoformat()}


@router.post("/events/{event_id}/rsvp")
async def rsvp_event_endpoint(
    event_id: int,
    body: RsvpIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> dict[str, Any]:
    ev = await require_owned(session, AlumniEvent, event_id, tenant_id)
    alm = await require_owned(session, AlumniProfile, body.alumni_id, tenant_id)
    reg = await rsvp_alumni_event(session, tenant_id, ev, alm, body.rsvp_status, body.notes)
    return {"id": reg.id, "event_id": ev.id, "alumni_id": alm.id, "rsvp_status": reg.rsvp_status}


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_alumni_event(
    event_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_WRITE_PERMS)),
) -> None:
    ev = await require_owned(session, AlumniEvent, event_id, tenant_id)
    await session.delete(ev)
    await session.commit()


# ---------------------------------------------------------------------------
# Contributions & Endowments Ledger
# ---------------------------------------------------------------------------
@router.get("/contributions")
async def list_alumni_contributions(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> list[dict[str, Any]]:
    rows = (
        await session.execute(
            scoped(select(AlumniContribution), AlumniContribution, tenant_id).order_by(AlumniContribution.contribution_date.desc())
        )
    ).scalars().all()
    profiles = {p.id: p for p in (await session.execute(scoped(select(AlumniProfile), AlumniProfile, tenant_id))).scalars().all()}
    return [
        {
            "id": c.id,
            "alumni_id": c.alumni_id,
            "alumni_name": profiles[c.alumni_id].full_name if c.alumni_id in profiles else None,
            "graduation_year": profiles[c.alumni_id].graduation_year if c.alumni_id in profiles else None,
            "contribution_type": c.contribution_type,
            "title": c.title,
            "amount_value": c.amount_value,
            "contribution_date": c.contribution_date.isoformat(),
            "academic_year": c.academic_year,
            "remarks": c.remarks,
        }
        for c in rows
    ]


@router.post("/contributions", status_code=status.HTTP_201_CREATED)
async def create_alumni_contribution(
    body: ContributionIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_WRITE_PERMS)),
) -> dict[str, Any]:
    await require_owned(session, AlumniProfile, body.alumni_id, tenant_id)
    c = AlumniContribution(
        tenant_id=tenant_id,
        alumni_id=body.alumni_id,
        contribution_type=body.contribution_type.upper(),
        title=body.title.strip(),
        amount_value=body.amount_value,
        contribution_date=body.contribution_date or date.today(),
        academic_year=body.academic_year,
        remarks=body.remarks,
    )
    session.add(c)
    await session.commit()
    await session.refresh(c)
    return {"id": c.id, "title": c.title, "amount_value": c.amount_value}


@router.delete("/contributions/{contrib_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_alumni_contribution(
    contrib_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_WRITE_PERMS)),
) -> None:
    c = await require_owned(session, AlumniContribution, contrib_id, tenant_id)
    await session.delete(c)
    await session.commit()


# ---------------------------------------------------------------------------
# OBE Alumni Indirect Surveys Link & NAAC 5.4 Export
# ---------------------------------------------------------------------------
@router.get("/obe-surveys")
async def list_alumni_obe_surveys(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> list[dict[str, Any]]:
    surveys = (
        await session.execute(
            scoped(select(Survey), Survey, tenant_id)
            .where(Survey.kind == SurveyKind.ALUMNI)
            .order_by(Survey.id.desc())
        )
    ).scalars().all()
    counts = dict(
        (
            await session.execute(
                select(SurveyResponse.survey_id, func.count(SurveyResponse.id))
                .join(Survey, Survey.id == SurveyResponse.survey_id)
                .where(Survey.tenant_id == tenant_id, Survey.kind == SurveyKind.ALUMNI)
                .group_by(SurveyResponse.survey_id)
            )
        ).all()
    )
    return [
        {
            "id": s.id,
            "title": s.title,
            "status": s.status.value,
            "program_id": s.program_id,
            "regulation_id": s.regulation_id,
            "response_count": counts.get(s.id, 0),
            "fill_path": f"/surveys/{s.id}/fill",
        }
        for s in surveys
    ]


@router.get("/naac-54.xlsx")
async def export_naac_54_excel(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> StreamingResponse:
    college = await session.get(College, tenant_id)
    profiles = (
        await session.execute(scoped(select(AlumniProfile), AlumniProfile, tenant_id).order_by(AlumniProfile.graduation_year.desc()))
    ).scalars().all()
    contribs = (
        await session.execute(scoped(select(AlumniContribution), AlumniContribution, tenant_id))
    ).scalars().all()
    events = (
        await session.execute(scoped(select(AlumniEvent), AlumniEvent, tenant_id))
    ).scalars().all()

    content = build_naac_metric_54_excel_bytes(
        college.name if college else "Institution",
        list(profiles),
        list(contribs),
        list(events),
    )
    return StreamingResponse(
        io.BytesIO(content),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="NAAC_Criterion_5_4_Alumni.xlsx"'},
    )

