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
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import (
    AttendanceSession,
    College,
    Course,
    Department,
    Program,
    Regulation,
    Student,
    TenantRole,
    User,
    UserRoleAssignment,
)
from app.models.lms import LectureDeliveryLog
from app.models.placements import StudentPlacementOffer, StudentProgression
from app.services.compliance import calculate_compliance_readiness
from app.services.naac_ssr import generate_naac_ssr_workbook
from app.services.nba_sar import generate_nba_sar_workbook
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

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
    """High-level summary and institutional overview counts of accreditation filing readiness."""
    res = await calculate_compliance_readiness(
        session=session,
        tenant_id=tenant_id,
        academic_year=academic_year,
    )
    college = (await session.execute(select(College).where(College.id == tenant_id))).scalar_one_or_none()
    regs = (await session.execute(scoped(select(Regulation), Regulation, tenant_id))).scalars().all()
    departments_count = (await session.execute(scoped(select(func.count(Department.id)), Department, tenant_id))).scalar_one() or 0
    programs_count = (await session.execute(scoped(select(func.count(Program.id)), Program, tenant_id))).scalar_one() or 0
    students_count = (await session.execute(scoped(select(func.count(Student.id)), Student, tenant_id))).scalar_one() or 0
    portal_excluded_user_ids = (
        select(UserRoleAssignment.user_id)
        .join(TenantRole, TenantRole.id == UserRoleAssignment.tenant_role_id)
        .where(
            UserRoleAssignment.tenant_id == tenant_id,
            TenantRole.portal_scope.in_(["STUDENT", "PARENT"]),
        )
    )
    faculty_count = (
        await session.execute(
            select(func.count(User.id)).where(
                User.college_id == tenant_id,
                User.is_active.is_(True),
                User.role.in_([Role.FACULTY, Role.HOD, Role.BOS]),
                User.id.notin_(portal_excluded_user_ids),
            )
        )
    ).scalar_one() or 0
    courses_count = (await session.execute(scoped(select(func.count(Course.id)), Course, tenant_id))).scalar_one() or 0
    placements_count = (
        await session.execute(
            scoped(select(func.count(StudentPlacementOffer.id)), StudentPlacementOffer, tenant_id)
        )
    ).scalar_one() or 0
    progressions_count = (
        await session.execute(
            scoped(select(func.count(StudentProgression.id)), StudentProgression, tenant_id)
        )
    ).scalar_one() or 0
    attendance_sessions_count = (
        await session.execute(
            scoped(select(func.count(AttendanceSession.id)), AttendanceSession, tenant_id)
        )
    ).scalar_one() or 0
    lms_topics_count = (
        await session.execute(
            scoped(select(func.count(LectureDeliveryLog.id)), LectureDeliveryLog, tenant_id)
        )
    ).scalar_one() or 0

    return {
        "academic_year": academic_year,
        "college": {
            "id": college.id if college else tenant_id,
            "name": college.name if college else res["college_name"],
            "code": college.code if college else "",
            "vision": college.vision if college else None,
            "mission": college.mission if college else None,
        },
        "regulations": [{"id": r.id, "code": r.code, "year": r.year} for r in regs],
        "departments_count": departments_count,
        "programs_count": programs_count,
        "students_count": students_count,
        "faculty_count": faculty_count,
        "courses_count": courses_count,
        "placements_count": placements_count,
        "progressions_count": progressions_count,
        "attendance_sessions_count": attendance_sessions_count,
        "lms_topics_count": lms_topics_count,
        "nba_readiness_pct": res["nba_readiness_pct"],
        "naac_readiness_pct": res["naac_readiness_pct"],
        "overall_status": res["overall_status"],
        "ready_checks": res["ready_checks"],
        "total_checks": res["total_checks"],
    }
