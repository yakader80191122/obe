"""Admissions & Enrolment Router (Multi-Tenant SaaS Module).

Provides dynamic onboarding APIs:
1. GET /admissions/template - Dynamic Excel template with live college reference catalog
2. POST /admissions/validate - Pre-flight dry-run validation with row-by-row status
3. POST /admissions/import - Atomic commit of students and course enrollments
4. GET /admissions/stats - High-level cohort and admission statistics for the college
"""
from __future__ import annotations

import zipfile
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from openpyxl.utils.exceptions import InvalidFileException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Course, Department, Enrollment, Program, Regulation, Student, User
from app.services.admission_importer import generate_admission_template, process_admission_excel
from app.tenancy import get_tenant_id, require_roles, scoped

router = APIRouter(prefix="/admissions", tags=["admissions"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY, Role.MODULE_COORDINATOR, Role.BOS, perm="admissions.import.manage")
_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("/template")
async def download_admissions_template(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> Response:
    """Download dynamic multi-tenant Excel template populated with the calling college's catalog."""
    content = await generate_admission_template(session, tenant_id)
    return Response(
        content=content,
        media_type=_XLSX,
        headers={"Content-Disposition": 'attachment; filename="college-admissions-onboarding-template.xlsx"'},
    )


@router.post("/validate")
async def validate_admissions_file(
    file: UploadFile = File(...),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Pre-flight dry-run check of uploaded Excel file.

    Returns detailed preview of valid rows, updates, and errors without touching the DB.
    """
    if not file.filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Uploaded file must be an Excel workbook (.xlsx)")

    try:
        data = await file.read()
        result = await process_admission_excel(
            file_bytes=data,
            session=session,
            tenant_id=tenant_id,
            dry_run=True,
            skip_errors=False,
        )
        return result
    except (zipfile.BadZipFile, InvalidFileException) as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Corrupted or invalid Excel format: {str(e)}")


@router.post("/import")
async def commit_admissions_import(
    file: UploadFile = File(...),
    skip_errors: bool = Query(False, description="If true, valid rows are imported while skipping invalid rows"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Atomic commit of validated admissions Excel file."""
    if not file.filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Uploaded file must be an Excel workbook (.xlsx)")

    try:
        data = await file.read()
        result = await process_admission_excel(
            file_bytes=data,
            session=session,
            tenant_id=tenant_id,
            dry_run=False,
            skip_errors=skip_errors,
        )

        if not result["can_commit"]:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "message": "File contains errors. Fix them or pass skip_errors=true to import valid rows.",
                    "summary": result["summary"],
                },
            )

        return result
    except (zipfile.BadZipFile, InvalidFileException) as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Corrupted or invalid Excel format: {str(e)}")


@router.get("/stats")
async def get_admissions_statistics(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Get high-level onboarding & cohort stats for the tenant."""
    total_students = (await session.execute(
        select(func.count(Student.id)).where(Student.tenant_id == tenant_id)
    )).scalar() or 0

    total_depts = (await session.execute(
        select(func.count(Department.id)).where(Department.tenant_id == tenant_id)
    )).scalar() or 0

    total_programs = (await session.execute(
        select(func.count(Program.id)).where(Program.tenant_id == tenant_id)
    )).scalar() or 0

    total_regulations = (await session.execute(
        select(func.count(Regulation.id)).where(Regulation.tenant_id == tenant_id)
    )).scalar() or 0

    total_enrollments = (await session.execute(
        select(func.count(Enrollment.id)).where(Enrollment.tenant_id == tenant_id)
    )).scalar() or 0

    total_courses = (await session.execute(
        select(func.count(Course.id)).where(Course.tenant_id == tenant_id)
    )).scalar() or 0

    return {
        "tenant_id": tenant_id,
        "total_students": total_students,
        "total_departments": total_depts,
        "total_programs": total_programs,
        "total_regulations": total_regulations,
        "total_courses": total_courses,
        "total_enrollments": total_enrollments,
    }
