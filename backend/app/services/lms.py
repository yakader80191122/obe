"""Teaching-Learning & LMS Service (Multi-Tenant B2B SaaS).

Calculates Course Outcome delivery metrics and lesson progress for NBA Criterion 2:
- CO coverage calculation (delivered hours vs planned syllabus hours).
- Teaching Pedagogy distribution (Chalk & Talk, PPT, Blended, Case Study, etc.).
- Lesson Plan tracking and curriculum delay alerts.
"""
from __future__ import annotations

from typing import Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CO, Course
from app.models.lms import CourseMaterial, LectureDeliveryLog
from app.tenancy import require_owned, scoped


async def calculate_co_delivery_progress(
    session: AsyncSession,
    tenant_id: int,
    course_id: int,
    term: str = "2026-Odd",
) -> dict[str, Any]:
    """Calculate lecture delivery progress per Course Outcome (CO) and pedagogy breakdown."""
    course = await require_owned(session, Course, course_id, tenant_id)

    # 1. Fetch all Course Outcomes
    cos = (await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == course_id).order_by(CO.code)
    )).scalars().all()

    # 2. Fetch all lecture logs for this course and term
    logs = (await session.execute(
        scoped(select(LectureDeliveryLog), LectureDeliveryLog, tenant_id).where(
            LectureDeliveryLog.course_id == course_id,
            LectureDeliveryLog.term == term,
        ).order_by(LectureDeliveryLog.lecture_no)
    )).scalars().all()

    total_lectures = len(logs)
    total_minutes = sum(log.duration_minutes for log in logs)
    total_hours = round(total_minutes / 60.0, 1)

    # Standard planned hours based on credits (typically 1 credit = 15 hours)
    total_planned_hours = max(course.credits * 15, 45)
    planned_hours_per_co = round(total_planned_hours / max(len(cos), 1), 1)

    # Aggregate by CO
    co_stats: dict[int, dict[str, Any]] = {}
    for co in cos:
        co_stats[co.id] = {
            "co_id": co.id,
            "co_code": co.code,
            "statement": co.statement,
            "bloom": co.bloom.value if hasattr(co.bloom, "value") else str(co.bloom),
            "delivered_lectures": 0,
            "delivered_hours": 0.0,
            "planned_hours": planned_hours_per_co,
            "completion_pct": 0.0,
            "status": "NOT_STARTED",
        }

    # Pedagogy distribution
    pedagogy_counts: dict[str, int] = {}

    for log in logs:
        # Tally pedagogy
        ped = log.pedagogy.value if hasattr(log.pedagogy, "value") else str(log.pedagogy)
        pedagogy_counts[ped] = pedagogy_counts.get(ped, 0) + 1

        if log.co_id and log.co_id in co_stats:
            co_stats[log.co_id]["delivered_lectures"] += 1
            co_stats[log.co_id]["delivered_hours"] += round(log.duration_minutes / 60.0, 1)

    # Compute percentages and status
    for st in co_stats.values():
        st["delivered_hours"] = round(st["delivered_hours"], 1)
        if st["planned_hours"] > 0:
            pct = round((st["delivered_hours"] / st["planned_hours"]) * 100.0, 1)
            st["completion_pct"] = min(pct, 100.0)
        else:
            st["completion_pct"] = 100.0 if st["delivered_hours"] > 0 else 0.0

        if st["completion_pct"] >= 90.0:
            st["status"] = "COMPLETED"
        elif st["completion_pct"] >= 50.0:
            st["status"] = "ON_TRACK"
        elif st["completion_pct"] > 0.0:
            st["status"] = "IN_PROGRESS"
        else:
            st["status"] = "NOT_STARTED"

    overall_pct = round((total_hours / total_planned_hours) * 100.0, 1) if total_planned_hours > 0 else 0.0

    # Fetch materials count
    materials_count = (await session.execute(
        scoped(select(CourseMaterial), CourseMaterial, tenant_id).where(
            CourseMaterial.course_id == course_id
        )
    )).scalars().all()

    return {
        "course_id": course.id,
        "course_code": course.code,
        "course_title": course.title,
        "term": term,
        "total_lectures_delivered": total_lectures,
        "total_hours_delivered": total_hours,
        "total_planned_hours": total_planned_hours,
        "overall_completion_pct": min(overall_pct, 100.0),
        "co_progress": list(co_stats.values()),
        "pedagogy_breakdown": pedagogy_counts,
        "materials_count": len(materials_count),
    }
