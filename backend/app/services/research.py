"""Research, Publications, Patents, Grants & PG/PhD Supervision Service (Multi-Tenant B2B SaaS)."""
from __future__ import annotations

import io
from datetime import date
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.institution import TenantInstitutionConfig
from app.models.research import (
    FundedProject,
    ResearchPatent,
    ResearchPublication,
    ResearchScholar,
    ScholarMilestone,
)
from app.tenancy import scoped


def compute_h_index(citations: list[int]) -> int:
    """Compute Hirsch H-index: max h such that h papers have >= h citations."""
    sorted_c = sorted((max(0, int(c)) for c in citations), reverse=True)
    h = 0
    for idx, c in enumerate(sorted_c, start=1):
        if c >= idx:
            h = idx
        else:
            break
    return h


STAGE_BY_MILESTONE = {
    "ADMISSION": "COURSEWORK",
    "COURSEWORK": "COURSEWORK",
    "DC_REVIEW": "DC_REVIEW",
    "PUBLICATION_REQ": "DC_REVIEW",
    "SYNOPSIS": "SYNOPSIS_SUBMITTED",
    "THESIS_SUBMISSION": "THESIS_SUBMITTED",
    "VIVA_VOCE": "VIVA_COMPLETED",
    "DEGREE_AWARD": "AWARDED",
}


async def add_scholar_milestone_and_advance(
    session: AsyncSession,
    tenant_id: int,
    scholar: ResearchScholar,
    milestone_type: str,
    milestone_date: date,
    outcome: str = "COMPLETED",
    remarks: str | None = None,
) -> ScholarMilestone:
    mtype = milestone_type.upper().strip()
    mout = outcome.upper().strip()
    ms = ScholarMilestone(
        tenant_id=tenant_id,
        scholar_id=scholar.id,
        milestone_type=mtype,
        milestone_date=milestone_date,
        outcome=mout,
        remarks=remarks,
    )
    session.add(ms)
    if mout == "COMPLETED" and mtype in STAGE_BY_MILESTONE:
        scholar.current_stage = STAGE_BY_MILESTONE[mtype]
        if mtype == "DEGREE_AWARD":
            scholar.status = "AWARDED"
    await session.commit()
    await session.refresh(ms)
    return ms


async def get_research_analytics(session: AsyncSession, tenant_id: int) -> dict[str, Any]:
    cfg = (
        await session.execute(scoped(select(TenantInstitutionConfig), TenantInstitutionConfig, tenant_id))
    ).scalar_one_or_none()
    module_enabled = True
    is_school = False
    if cfg:
        is_school = cfg.institution_type == "SCHOOL_K12"
        module_enabled = cfg.enabled_modules.get("research", True)

    pubs = (await session.execute(scoped(select(ResearchPublication), ResearchPublication, tenant_id))).scalars().all()
    patents = (await session.execute(scoped(select(ResearchPatent), ResearchPatent, tenant_id))).scalars().all()
    projects = (await session.execute(scoped(select(FundedProject), FundedProject, tenant_id))).scalars().all()
    scholars = (await session.execute(scoped(select(ResearchScholar), ResearchScholar, tenant_id))).scalars().all()

    citations = [p.citations_count for p in pubs]
    return {
        "module_enabled": module_enabled,
        "is_school_mode": is_school,
        "total_publications": len(pubs),
        "verified_publications": sum(1 for p in pubs if p.verification_status == "VERIFIED"),
        "sci_scopus_count": sum(1 for p in pubs if p.indexing in ("SCI", "SCOPUS", "WEB_OF_SCIENCE")),
        "total_citations": sum(citations),
        "h_index": compute_h_index(citations),
        "total_patents": len(patents),
        "granted_patents": sum(1 for pt in patents if pt.status == "GRANTED"),
        "total_projects": len(projects),
        "total_sanctioned_amount": round(sum(pr.sanctioned_amount for pr in projects), 2),
        "total_received_amount": round(sum(pr.amount_received for pr in projects), 2),
        "active_scholars": sum(1 for sc in scholars if sc.status == "ACTIVE"),
        "awarded_scholars": sum(1 for sc in scholars if sc.status == "AWARDED"),
    }


def build_naac_criterion3_excel_bytes(
    college_name: str,
    pubs: list[ResearchPublication],
    patents: list[ResearchPatent],
    projects: list[FundedProject],
    scholars: list[ResearchScholar],
    depts: dict[int, str],
) -> bytes:
    """Build formatted 4-sheet NAAC Criterion 3 / NBA Criterion 8 Research & Innovation Workbook."""
    wb = Workbook()
    header_fill = PatternFill(start_color="312E81", end_color="312E81", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=11)

    def _style_sheet(ws, title_text: str, headers: list[str], widths: list[int]) -> None:
        ws["A1"] = f"{college_name} — {title_text}"
        ws["A1"].font = Font(bold=True, size=13, color="1E1B4B")
        ws.append([])
        ws.append(headers)
        for idx in range(1, len(headers) + 1):
            c = ws.cell(row=3, column=idx)
            c.fill = header_fill
            c.font = header_font
            c.alignment = Alignment(horizontal="center")
        for idx, w in enumerate(widths, start=1):
            ws.column_dimensions[chr(64 + idx)].width = w

    ws_pub = wb.active
    ws_pub.title = "3.3 Publications"
    _style_sheet(
        ws_pub,
        "NAAC 3.3 Research Publications in Journals & Conferences",
        ["Title", "Lead Author", "Department", "Type", "Indexing", "Journal/Venue", "Year", "DOI", "Impact Factor", "Citations", "Status"],
        [36, 22, 18, 14, 14, 28, 8, 22, 13, 10, 12],
    )
    for p in pubs:
        ws_pub.append([
            p.title, p.author_name, depts.get(p.department_id or 0, "General"),
            p.pub_type, p.indexing, p.journal_or_venue, p.publication_year,
            p.doi or "", p.impact_factor, p.citations_count, p.verification_status,
        ])

    ws_pat = wb.create_sheet("3.4 Patents & IPR")
    _style_sheet(
        ws_pat,
        "NAAC 3.4 Patents & Intellectual Property Rights",
        ["Application No", "Title", "Inventors", "Department", "Jurisdiction", "Status", "Filing Date", "Grant Date"],
        [20, 36, 28, 18, 14, 14, 14, 14],
    )
    for pt in patents:
        ws_pat.append([
            pt.application_no, pt.title, pt.inventors, depts.get(pt.department_id or 0, "General"),
            pt.jurisdiction, pt.status,
            pt.filing_date.isoformat() if pt.filing_date else "",
            pt.grant_date.isoformat() if pt.grant_date else "",
        ])

    ws_prj = wb.create_sheet("3.1 Grants & Consultancy")
    _style_sheet(
        ws_prj,
        "NAAC 3.1 Sponsored Research Grants & Consultancy Projects",
        ["Sanction Ref", "Project Title", "PI Name", "Department", "Type", "Funding Agency", "Sanctioned (₹)", "Received (₹)", "Status"],
        [18, 36, 22, 18, 18, 24, 16, 16, 14],
    )
    for pr in projects:
        ws_prj.append([
            pr.sanction_ref_no or "", pr.project_title, pr.pi_name, depts.get(pr.department_id or 0, "General"),
            pr.project_type, pr.funding_agency, pr.sanctioned_amount, pr.amount_received, pr.status,
        ])

    ws_sch = wb.create_sheet("3.2 PG & PhD Scholars")
    _style_sheet(
        ws_sch,
        "NAAC 3.2 PG / PhD Scholars Supervised",
        ["Reg No", "Scholar Name", "Program", "Mode", "Guide", "Research Area", "Current Stage", "Status"],
        [18, 24, 12, 14, 22, 32, 20, 14],
    )
    for sc in scholars:
        ws_sch.append([
            sc.registration_no, sc.scholar_name, sc.program_type, sc.registration_mode,
            sc.guide_name, sc.research_area, sc.current_stage, sc.status,
        ])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()

