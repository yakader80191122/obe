"""Accreditation, Compliance & Quality Assurance Router (Multi-Tenant B2B SaaS).

Official Exporters:
1. GET /compliance/readiness - Institutional accreditation readiness score and audit checklist
2. GET /compliance/nba-sar.xlsx - Download official NBA Self Assessment Report (SAR) workbook
3. GET /compliance/naac-ssr.xlsx - Download official NAAC Self Study Report (SSR) Data Template
4. GET /compliance/summary - Executive overview of compliance metrics
"""
from __future__ import annotations

import io
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Regulation, User
from app.services.compliance import calculate_compliance_readiness
from app.services.naac_ssr import generate_naac_ssr_workbook
from app.services.nba_sar import generate_nba_sar_workbook
from app.tenancy import get_tenant_id, require_owned, require_roles

router = APIRouter(prefix="/compliance", tags=["compliance"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY, perm="compliance.export")

_XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("/readiness")
async def get_accreditation_readiness(
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Assess institutional readiness and audit compliance for NBA SAR and NAAC SSR."""
    return await calculate_compliance_readiness(
        session=session,
        tenant_id=tenant_id,
        academic_year=academic_year,
    )


@router.get("/nba-sar.xlsx")
async def download_nba_sar_report(
    regulation_id: int = Query(...),
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> StreamingResponse:
    """Download official NBA Self Assessment Report (SAR) Excel workbook covering Criteria 1 to 4."""
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)

    workbook_bytes = await generate_nba_sar_workbook(
        session=session,
        tenant_id=tenant_id,
        regulation_id=regulation_id,
        academic_year=academic_year,
    )

    filename = f"NBA_SAR_{reg.code}_{academic_year.replace('-', '_')}.xlsx"
    return StreamingResponse(
        io.BytesIO(workbook_bytes),
        media_type=_XLSX_MIME,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/naac-ssr.xlsx")
async def download_naac_ssr_report(
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> StreamingResponse:
    """Download official NAAC Self Study Report (SSR) Data Template workbook."""
    workbook_bytes = await generate_naac_ssr_workbook(
        session=session,
        tenant_id=tenant_id,
        academic_year=academic_year,
    )

    filename = f"NAAC_SSR_Data_Template_{academic_year.replace('-', '_')}.xlsx"
    return StreamingResponse(
        io.BytesIO(workbook_bytes),
        media_type=_XLSX_MIME,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/summary")
async def get_compliance_summary(
    academic_year: str = Query("2026-2027"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """High-level summary of accreditation filing readiness."""
    res = await calculate_compliance_readiness(
        session=session,
        tenant_id=tenant_id,
        academic_year=academic_year,
    )
    return {
        "nba_readiness_pct": res["nba_readiness_pct"],
        "naac_readiness_pct": res["naac_readiness_pct"],
        "overall_status": res["overall_status"],
        "ready_checks": res["ready_checks"],
        "total_checks": res["total_checks"],
    }
