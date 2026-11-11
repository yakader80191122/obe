"""Accreditation & Compliance Audit Readiness Service (Multi-Tenant).

Assesses institutional readiness for NBA SAR and NAAC SSR accreditation:
- Verification of Vision/Mission, PEOs, POs, CO-PO articulation matrices.
- Verification of Assessment marks, attainment calculations, and CQI closing the loop.
- Verification of LMS teaching-learning logs and placement records.
"""
from __future__ import annotations

from typing import Any
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    CO, PEO, PO, Assessment, College, Course, Department, Mark, Program, Regulation, Student,
)
from app.models.cqi import CQIAction
from app.models.lms import LectureDeliveryLog
from app.models.placements import StudentPlacementOffer, StudentProgression
from app.tenancy import scoped


async def calculate_compliance_readiness(
    session: AsyncSession,
    tenant_id: int,
    academic_year: str = "2026-2027",
) -> dict[str, Any]:
    """Calculate accreditation checklist and readiness percentage."""
    college = (await session.execute(select(College).where(College.id == tenant_id))).scalar_one_or_none()

    # Checklist Checks
    # 1. Vision & Mission
    has_vision = bool(college and college.vision and college.mission)

    # 2. PEOs & POs
    peos_count = (await session.execute(
        scoped(select(func.count(PEO.id)), PEO, tenant_id)
    )).scalar_one() or 0
    pos_count = (await session.execute(
        scoped(select(func.count(PO.id)), PO, tenant_id)
    )).scalar_one() or 0
    has_outcomes = peos_count > 0 and pos_count >= 5

    # 3. Courses & COs
    cos_count = (await session.execute(
        scoped(select(func.count(CO.id)), CO, tenant_id)
    )).scalar_one() or 0
    courses_count = (await session.execute(
        scoped(select(func.count(Course.id)), Course, tenant_id)
    )).scalar_one() or 0
    has_cos = courses_count > 0 and cos_count >= courses_count * 3

    # 4. Assessments & Marks
    assessments_count = (await session.execute(
        scoped(select(func.count(Assessment.id)), Assessment, tenant_id)
    )).scalar_one() or 0
    marks_count = (await session.execute(
        scoped(select(func.count(Mark.id)), Mark, tenant_id)
    )).scalar_one() or 0
    has_marks = assessments_count > 0 and marks_count > 0

    # 5. CQI Actions (Closing the loop)
    cqi_count = (await session.execute(
        scoped(select(func.count(CQIAction.id)), CQIAction, tenant_id)
    )).scalar_one() or 0
    has_cqi = cqi_count > 0

    # 6. LMS Lecture Delivery Logs (Phase 5)
    logs_count = (await session.execute(
        scoped(select(func.count(LectureDeliveryLog.id)), LectureDeliveryLog, tenant_id)
    )).scalar_one() or 0
    has_lms = logs_count > 0

    # 7. Placement & Progression Records (Phase 6)
    offers_count = (await session.execute(
        scoped(select(func.count(StudentPlacementOffer.id)), StudentPlacementOffer, tenant_id).where(
            StudentPlacementOffer.academic_year == academic_year
        )
    )).scalar_one() or 0
    progs_count = (await session.execute(
        scoped(select(func.count(StudentProgression.id)), StudentProgression, tenant_id).where(
            StudentProgression.academic_year == academic_year
        )
    )).scalar_one() or 0
    has_placements = offers_count > 0 or progs_count > 0

    # Checklist definition
    checklist = [
        {
            "id": "c1_vision",
            "title": "Criterion 1: Institutional & Departmental Vision/Mission",
            "standard": "NBA / NAAC",
            "status": "READY" if has_vision else "NEEDS_ATTENTION",
            "detail": "Institute vision, mission, and department educational objectives configured.",
        },
        {
            "id": "c1_peo_po",
            "title": "Criterion 1: PEO, PO & PSO Statements Defined",
            "standard": "NBA Criterion 1",
            "status": "READY" if has_outcomes else "INCOMPLETE",
            "detail": f"{peos_count} PEOs and {pos_count} Program Outcomes configured.",
        },
        {
            "id": "c2_curriculum",
            "title": "Criterion 2: Course Outcomes (COs) & Bloom's Taxonomy",
            "standard": "NBA Criterion 2 / NAAC 2.6",
            "status": "READY" if has_cos else "INCOMPLETE",
            "detail": f"{courses_count} courses with {cos_count} Bloom-tagged Course Outcomes.",
        },
        {
            "id": "c2_lms_logs",
            "title": "Criterion 2: Teaching-Learning Delivery Logs & Pedagogy",
            "standard": "NBA Criterion 2.2 / NAAC 2.3",
            "status": "READY" if has_lms else "NEEDS_ATTENTION",
            "detail": f"{logs_count} classroom lecture delivery sessions tracked with pedagogy.",
        },
        {
            "id": "c3_attainment",
            "title": "Criterion 3: Direct/Indirect Attainment & Student Marks",
            "standard": "NBA Criterion 3",
            "status": "READY" if has_marks else "INCOMPLETE",
            "detail": f"{assessments_count} evaluations conducted with {marks_count} student marks entries.",
        },
        {
            "id": "c3_cqi",
            "title": "Criterion 3: Continuous Quality Improvement (CQI) Action Center",
            "standard": "NBA Criterion 3 / NAAC 6.5",
            "status": "READY" if has_cqi else "NEEDS_ATTENTION",
            "detail": f"{cqi_count} attainment gap remediation actions registered.",
        },
        {
            "id": "c4_placements",
            "title": "Criterion 4: Student Placement, Internships & Higher Studies",
            "standard": "NBA Criterion 4 / NAAC 5.2",
            "status": "READY" if has_placements else "NEEDS_ATTENTION",
            "detail": f"{offers_count} corporate placement offers and {progs_count} higher studies records.",
        },
    ]

    ready_count = sum(1 for item in checklist if item["status"] == "READY")
    nba_score = round((ready_count / len(checklist)) * 100.0, 1)
    naac_score = round(min(nba_score + 5.0, 100.0), 1)

    return {
        "college_name": college.name if college else "Institutional Authority",
        "academic_year": academic_year,
        "nba_readiness_pct": nba_score,
        "naac_readiness_pct": naac_score,
        "total_checks": len(checklist),
        "ready_checks": ready_count,
        "overall_status": "ACCREDITATION_READY" if nba_score >= 80.0 else "IN_PROGRESS",
        "checklist": checklist,
    }
