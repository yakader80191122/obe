"""Research, Publications, Patents, Grants & PG/PhD Supervision Router (Multi-Tenant B2B SaaS).

Dynamic RBAC & Accreditation Ready (NAAC Criterion 3 / NBA Criterion 8):
- Analytics & NAAC Export: GET /research/analytics, GET /research/naac-criterion3.xlsx
- Publications: GET/POST/DELETE /research/publications, POST /research/publications/{id}/verify
- Patents: GET/POST/DELETE /research/patents
- Funded Projects & Grants: GET/POST/DELETE /research/projects
- PG/PhD Scholars & Milestones: GET/POST/DELETE /research/scholars,
  POST /research/scholars/{id}/milestones
"""
from __future__ import annotations

import io
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import College, Department, User
from app.models.research import (
    FundedProject,
    ResearchPatent,
    ResearchPublication,
    ResearchScholar,
)
from app.services.research import (
    add_scholar_milestone_and_advance,
    build_naac_criterion3_excel_bytes,
    get_research_analytics,
)
from app.tenancy import get_tenant_id, require_owned, require_permission, scoped

router = APIRouter(prefix="/research", tags=["research"])

_READ_PERMS = ("research.manage", "research.view", "research.publications.manage", "research.grants.manage", "research.scholars.supervise")


class PublicationIn(BaseModel):
    author_name: str = Field(..., min_length=2, max_length=160)
    co_authors: str | None = None
    department_id: int | None = None
    title: str = Field(..., min_length=3, max_length=350)
    pub_type: str = Field("JOURNAL")
    indexing: str = Field("SCOPUS")
    journal_or_venue: str = Field(..., min_length=2, max_length=255)
    publication_year: int = Field(2026, ge=1950, le=2100)
    academic_year: str = Field("2026-2027")
    doi: str | None = None
    issn_isbn: str | None = None
    impact_factor: float = Field(0.0, ge=0.0, le=200.0)
    citations_count: int = Field(0, ge=0)


class PatentIn(BaseModel):
    application_no: str = Field(..., min_length=2, max_length=80)
    title: str = Field(..., min_length=3, max_length=300)
    inventors: str = Field(..., min_length=2, max_length=255)
    department_id: int | None = None
    jurisdiction: str = Field("INDIA")
    status: str = Field("FILED")  # FILED | PUBLISHED | GRANTED
    filing_date: date | None = None
    grant_date: date | None = None
    commercialization_notes: str | None = None


class FundedProjectIn(BaseModel):
    pi_name: str = Field(..., min_length=2, max_length=150)
    department_id: int | None = None
    project_title: str = Field(..., min_length=3, max_length=300)
    project_type: str = Field("RESEARCH_GRANT")
    funding_agency: str = Field(..., min_length=2, max_length=160)
    sanction_ref_no: str | None = None
    sanctioned_amount: float = Field(..., ge=0.0)
    amount_received: float = Field(0.0, ge=0.0)
    start_date: date | None = None
    end_date: date | None = None
    status: str = Field("ONGOING")


class ScholarIn(BaseModel):
    registration_no: str = Field(..., min_length=2, max_length=60)
    scholar_name: str = Field(..., min_length=2, max_length=150)
    department_id: int | None = None
    program_type: str = Field("PHD")  # PHD | MTECH | MPHIL | STEM_PROJECT
    registration_mode: str = Field("FULL_TIME")
    guide_name: str = Field(..., min_length=2, max_length=150)
    research_area: str = Field(..., min_length=2, max_length=255)
    enrollment_date: date | None = None


class MilestoneIn(BaseModel):
    milestone_type: str = Field("DC_REVIEW")
    milestone_date: date | None = None
    outcome: str = Field("COMPLETED")
    remarks: str | None = None


@router.get("/analytics")
async def get_research_analytics_endpoint(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> dict[str, Any]:
    return await get_research_analytics(session, tenant_id)


# ---------------------------------------------------------------------------
# Publications
# ---------------------------------------------------------------------------
@router.get("/publications")
async def list_publications(
    indexing: str | None = Query(None),
    year: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> list[dict[str, Any]]:
    stmt = scoped(select(ResearchPublication), ResearchPublication, tenant_id).order_by(
        ResearchPublication.publication_year.desc(), ResearchPublication.id.desc()
    )
    if indexing:
        stmt = stmt.where(ResearchPublication.indexing == indexing.upper())
    if year:
        stmt = stmt.where(ResearchPublication.publication_year == year)
    pubs = (await session.execute(stmt)).scalars().all()
    depts = {d.id: d.name for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()}

    return [
        {
            "id": p.id,
            "author_name": p.author_name,
            "co_authors": p.co_authors,
            "department_id": p.department_id,
            "department_name": depts.get(p.department_id) if p.department_id else None,
            "title": p.title,
            "pub_type": p.pub_type,
            "indexing": p.indexing,
            "journal_or_venue": p.journal_or_venue,
            "publication_year": p.publication_year,
            "academic_year": p.academic_year,
            "doi": p.doi,
            "issn_isbn": p.issn_isbn,
            "impact_factor": p.impact_factor,
            "citations_count": p.citations_count,
            "verification_status": p.verification_status,
        }
        for p in pubs
    ]


@router.post("/publications", status_code=status.HTTP_201_CREATED)
async def create_publication(
    body: PublicationIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("research.manage", "research.publications.manage")),
) -> dict[str, Any]:
    if body.department_id is not None:
        await require_owned(session, Department, body.department_id, tenant_id)

    pub = ResearchPublication(
        tenant_id=tenant_id,
        faculty_user_id=user.id,
        department_id=body.department_id,
        author_name=body.author_name.strip(),
        co_authors=body.co_authors,
        title=body.title.strip(),
        pub_type=body.pub_type.upper(),
        indexing=body.indexing.upper(),
        journal_or_venue=body.journal_or_venue.strip(),
        publication_year=body.publication_year,
        academic_year=body.academic_year,
        doi=body.doi,
        issn_isbn=body.issn_isbn,
        impact_factor=body.impact_factor,
        citations_count=body.citations_count,
        verification_status="SUBMITTED",
    )
    session.add(pub)
    await session.commit()
    await session.refresh(pub)
    return {"id": pub.id, "title": pub.title, "indexing": pub.indexing, "verification_status": pub.verification_status}


@router.post("/publications/{pub_id}/verify")
async def verify_publication(
    pub_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("compliance.export", "research.verify")),
) -> dict[str, Any]:
    pub = await require_owned(session, ResearchPublication, pub_id, tenant_id)
    pub.verification_status = "VERIFIED"
    await session.commit()
    return {"id": pub.id, "verification_status": pub.verification_status}


@router.delete("/publications/{pub_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_publication(
    pub_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("research.manage", "research.publications.manage")),
) -> None:
    pub = await require_owned(session, ResearchPublication, pub_id, tenant_id)
    await session.delete(pub)
    await session.commit()


# ---------------------------------------------------------------------------
# Patents & IPR
# ---------------------------------------------------------------------------
@router.get("/patents")
async def list_patents(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> list[dict[str, Any]]:
    rows = (
        await session.execute(scoped(select(ResearchPatent), ResearchPatent, tenant_id).order_by(ResearchPatent.id.desc()))
    ).scalars().all()
    depts = {d.id: d.name for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()}
    return [
        {
            "id": p.id,
            "application_no": p.application_no,
            "title": p.title,
            "inventors": p.inventors,
            "department_id": p.department_id,
            "department_name": depts.get(p.department_id) if p.department_id else None,
            "jurisdiction": p.jurisdiction,
            "status": p.status,
            "filing_date": p.filing_date.isoformat() if p.filing_date else None,
            "grant_date": p.grant_date.isoformat() if p.grant_date else None,
            "commercialization_notes": p.commercialization_notes,
        }
        for p in rows
    ]


@router.post("/patents", status_code=status.HTTP_201_CREATED)
async def create_patent(
    body: PatentIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("research.manage", "research.publications.manage")),
) -> dict[str, Any]:
    app_no = body.application_no.strip().upper()
    dup = (
        await session.execute(scoped(select(ResearchPatent), ResearchPatent, tenant_id).where(ResearchPatent.application_no == app_no))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Patent application {app_no} already registered")
    if body.department_id is not None:
        await require_owned(session, Department, body.department_id, tenant_id)

    pat = ResearchPatent(
        tenant_id=tenant_id,
        faculty_user_id=user.id,
        department_id=body.department_id,
        application_no=app_no,
        title=body.title.strip(),
        inventors=body.inventors.strip(),
        jurisdiction=body.jurisdiction.upper(),
        status=body.status.upper(),
        filing_date=body.filing_date,
        grant_date=body.grant_date,
        commercialization_notes=body.commercialization_notes,
    )
    session.add(pat)
    await session.commit()
    await session.refresh(pat)
    return {"id": pat.id, "application_no": pat.application_no, "status": pat.status}


@router.delete("/patents/{pat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_patent(
    pat_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("research.manage", "research.publications.manage")),
) -> None:
    pat = await require_owned(session, ResearchPatent, pat_id, tenant_id)
    await session.delete(pat)
    await session.commit()


# ---------------------------------------------------------------------------
# Funded Research Grants & Consultancy Projects
# ---------------------------------------------------------------------------
@router.get("/projects")
async def list_funded_projects(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> list[dict[str, Any]]:
    rows = (
        await session.execute(scoped(select(FundedProject), FundedProject, tenant_id).order_by(FundedProject.id.desc()))
    ).scalars().all()
    depts = {d.id: d.name for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()}
    return [
        {
            "id": p.id,
            "pi_name": p.pi_name,
            "department_id": p.department_id,
            "department_name": depts.get(p.department_id) if p.department_id else None,
            "project_title": p.project_title,
            "project_type": p.project_type,
            "funding_agency": p.funding_agency,
            "sanction_ref_no": p.sanction_ref_no,
            "sanctioned_amount": p.sanctioned_amount,
            "amount_received": p.amount_received,
            "start_date": p.start_date.isoformat() if p.start_date else None,
            "end_date": p.end_date.isoformat() if p.end_date else None,
            "status": p.status,
        }
        for p in rows
    ]


@router.post("/projects", status_code=status.HTTP_201_CREATED)
async def create_funded_project(
    body: FundedProjectIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("research.manage", "research.grants.manage")),
) -> dict[str, Any]:
    if body.department_id is not None:
        await require_owned(session, Department, body.department_id, tenant_id)

    prj = FundedProject(
        tenant_id=tenant_id,
        pi_user_id=user.id,
        department_id=body.department_id,
        pi_name=body.pi_name.strip(),
        project_title=body.project_title.strip(),
        project_type=body.project_type.upper(),
        funding_agency=body.funding_agency.strip(),
        sanction_ref_no=body.sanction_ref_no,
        sanctioned_amount=body.sanctioned_amount,
        amount_received=body.amount_received,
        start_date=body.start_date,
        end_date=body.end_date,
        status=body.status.upper(),
    )
    session.add(prj)
    await session.commit()
    await session.refresh(prj)
    return {"id": prj.id, "project_title": prj.project_title, "sanctioned_amount": prj.sanctioned_amount}


@router.delete("/projects/{prj_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_funded_project(
    prj_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("research.manage", "research.grants.manage")),
) -> None:
    prj = await require_owned(session, FundedProject, prj_id, tenant_id)
    await session.delete(prj)
    await session.commit()


# ---------------------------------------------------------------------------
# PG / PhD Scholars & Milestone Tracker
# ---------------------------------------------------------------------------
@router.get("/scholars")
async def list_scholars(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission(*_READ_PERMS)),
) -> list[dict[str, Any]]:
    scholars = (
        await session.execute(scoped(select(ResearchScholar), ResearchScholar, tenant_id).order_by(ResearchScholar.id.desc()))
    ).scalars().all()
    depts = {d.id: d.name for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()}
    return [
        {
            "id": sc.id,
            "registration_no": sc.registration_no,
            "scholar_name": sc.scholar_name,
            "department_id": sc.department_id,
            "department_name": depts.get(sc.department_id) if sc.department_id else None,
            "program_type": sc.program_type,
            "registration_mode": sc.registration_mode,
            "guide_name": sc.guide_name,
            "research_area": sc.research_area,
            "enrollment_date": sc.enrollment_date.isoformat() if sc.enrollment_date else None,
            "current_stage": sc.current_stage,
            "status": sc.status,
            "milestones": [
                {
                    "id": m.id,
                    "milestone_type": m.milestone_type,
                    "milestone_date": m.milestone_date.isoformat(),
                    "outcome": m.outcome,
                    "remarks": m.remarks,
                }
                for m in (sc.milestones or [])
            ],
        }
        for sc in scholars
    ]


@router.post("/scholars", status_code=status.HTTP_201_CREATED)
async def create_scholar(
    body: ScholarIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(require_permission("research.manage", "research.scholars.supervise")),
) -> dict[str, Any]:
    reg_no = body.registration_no.strip().upper()
    dup = (
        await session.execute(scoped(select(ResearchScholar), ResearchScholar, tenant_id).where(ResearchScholar.registration_no == reg_no))
    ).scalar_one_or_none()
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Scholar registration {reg_no} already exists")
    if body.department_id is not None:
        await require_owned(session, Department, body.department_id, tenant_id)

    sc = ResearchScholar(
        tenant_id=tenant_id,
        guide_user_id=user.id,
        department_id=body.department_id,
        registration_no=reg_no,
        scholar_name=body.scholar_name.strip(),
        program_type=body.program_type.upper(),
        registration_mode=body.registration_mode.upper(),
        guide_name=body.guide_name.strip(),
        research_area=body.research_area.strip(),
        enrollment_date=body.enrollment_date,
        current_stage="COURSEWORK",
        status="ACTIVE",
    )
    session.add(sc)
    await session.commit()
    await session.refresh(sc)
    return {"id": sc.id, "registration_no": sc.registration_no, "current_stage": sc.current_stage}


@router.post("/scholars/{scholar_id}/milestones", status_code=status.HTTP_201_CREATED)
async def add_scholar_milestone_endpoint(
    scholar_id: int,
    body: MilestoneIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("research.manage", "research.scholars.supervise")),
) -> dict[str, Any]:
    scholar = await require_owned(session, ResearchScholar, scholar_id, tenant_id)
    ms = await add_scholar_milestone_and_advance(
        session,
        tenant_id,
        scholar,
        body.milestone_type,
        body.milestone_date or date.today(),
        body.outcome,
        body.remarks,
    )
    return {
        "id": ms.id,
        "milestone_type": ms.milestone_type,
        "outcome": ms.outcome,
        "scholar_stage": scholar.current_stage,
        "scholar_status": scholar.status,
    }


@router.delete("/scholars/{scholar_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_scholar(
    scholar_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("research.manage", "research.scholars.supervise")),
) -> None:
    sc = await require_owned(session, ResearchScholar, scholar_id, tenant_id)
    await session.delete(sc)
    await session.commit()


# ---------------------------------------------------------------------------
# NAAC Criterion 3 Multi-Tab Export
# ---------------------------------------------------------------------------
@router.get("/naac-criterion3.xlsx")
async def export_naac_criterion3_workbook(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: User = Depends(require_permission("compliance.export", "research.manage")),
) -> StreamingResponse:
    college = await session.get(College, tenant_id)
    pubs = (await session.execute(scoped(select(ResearchPublication), ResearchPublication, tenant_id))).scalars().all()
    patents = (await session.execute(scoped(select(ResearchPatent), ResearchPatent, tenant_id))).scalars().all()
    projects = (await session.execute(scoped(select(FundedProject), FundedProject, tenant_id))).scalars().all()
    scholars = (await session.execute(scoped(select(ResearchScholar), ResearchScholar, tenant_id))).scalars().all()
    depts = {d.id: d.name for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()}

    content = build_naac_criterion3_excel_bytes(
        college.name if college else "Institution",
        list(pubs),
        list(patents),
        list(projects),
        list(scholars),
        depts,
    )
    return StreamingResponse(
        io.BytesIO(content),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="NAAC_Criterion_3_Research.xlsx"'},
    )

