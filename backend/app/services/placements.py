"""Placement & Student Career Progression Analytics Engine (Multi-Tenant).

Computes critical metrics for NBA Criterion 4:
- Placement Index & Progression Rate (% of graduating cohort placed or higher studies/startups).
- Salary Package Analytics (Highest, Average, Median CTC in LPA).
- Recruiter Breakdown & Offer Type Distributions.
"""
from __future__ import annotations

import statistics
from typing import Any
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Student
from app.models.placements import (
    Company, OfferStatus, OfferType, PlacementDrive, ProgressionType,
    StudentPlacementOffer, StudentProgression,
)
from app.tenancy import scoped


async def calculate_placement_analytics(
    session: AsyncSession,
    tenant_id: int,
    academic_year: str = "2026-2027",
) -> dict[str, Any]:
    """Calculate NBA Criterion 4 student career progression metrics."""
    # 1. Total Final Year Cohort (students registered in the college)
    total_students_res = await session.execute(
        scoped(select(func.count(Student.id)), Student, tenant_id)
    )
    total_cohort = total_students_res.scalar_one() or 0

    # 2. Placement Offers
    offers_stmt = scoped(
        select(StudentPlacementOffer), StudentPlacementOffer, tenant_id
    ).where(StudentPlacementOffer.academic_year == academic_year)
    offers = (await session.execute(offers_stmt)).scalars().all()

    # Pre-fetch companies for names
    company_ids = list({o.company_id for o in offers})
    companies_stmt = scoped(select(Company), Company, tenant_id).where(Company.id.in_(company_ids))
    companies = (await session.execute(companies_stmt)).scalars().all() if company_ids else []
    company_name_map = {c.id: c.name for c in companies}

    # Accepted / Joined offers
    valid_offers = [o for o in offers if o.status != OfferStatus.REJECTED]
    unique_placed_student_ids = {o.student_id for o in valid_offers if o.offer_type in (OfferType.PLACEMENT, OfferType.PPO)}
    unique_placed_count = len(unique_placed_student_ids)

    # CTC calculations (for Placement and PPO)
    ctc_values = [o.ctc_lpa for o in valid_offers if o.offer_type in (OfferType.PLACEMENT, OfferType.PPO) and o.ctc_lpa > 0]
    highest_ctc = max(ctc_values) if ctc_values else 0.0
    avg_ctc = round(statistics.mean(ctc_values), 2) if ctc_values else 0.0
    median_ctc = round(statistics.median(ctc_values), 2) if ctc_values else 0.0
    min_ctc = min(ctc_values) if ctc_values else 0.0

    # 3. Higher Studies & Entrepreneurship (NBA Criterion 4.5 & 4.6)
    prog_stmt = scoped(
        select(StudentProgression), StudentProgression, tenant_id
    ).where(StudentProgression.academic_year == academic_year)
    progressions = (await session.execute(prog_stmt)).scalars().all()

    higher_studies_students = {
        p.student_id for p in progressions if p.progression_type == ProgressionType.HIGHER_STUDIES
    }
    entrepreneur_students = {
        p.student_id for p in progressions if p.progression_type == ProgressionType.ENTREPRENEURSHIP
    }

    higher_studies_count = len(higher_studies_students)
    entrepreneurship_count = len(entrepreneur_students)

    # Overall NBA Criterion 4 Career Progression (Unique students across Placement + Higher Studies + Startups)
    total_progressed_unique = len(unique_placed_student_ids | higher_studies_students | entrepreneur_students)

    denominator = max(total_cohort, total_progressed_unique, 1)
    placement_rate_pct = round((unique_placed_count / denominator) * 100.0, 1)
    progression_rate_pct = round((total_progressed_unique / denominator) * 100.0, 1)

    # Recruiter company breakdown
    recruiter_tally: dict[str, int] = {}
    for o in valid_offers:
        c_name = company_name_map.get(o.company_id, f"Company #{o.company_id}")
        recruiter_tally[c_name] = recruiter_tally.get(c_name, 0) + 1

    top_recruiters = sorted(
        [{"company": k, "offers": v} for k, v in recruiter_tally.items()],
        key=lambda x: x["offers"],
        reverse=True,
    )[:10]

    # Offer type breakdown
    offer_types_count = {
        "PLACEMENT": len([o for o in valid_offers if o.offer_type == OfferType.PLACEMENT]),
        "INTERNSHIP": len([o for o in valid_offers if o.offer_type == OfferType.INTERNSHIP]),
        "PPO": len([o for o in valid_offers if o.offer_type == OfferType.PPO]),
    }

    return {
        "academic_year": academic_year,
        "total_cohort": total_cohort,
        "total_offers": len(offers),
        "valid_offers": len(valid_offers),
        "unique_students_placed": unique_placed_count,
        "higher_studies_count": higher_studies_count,
        "entrepreneurship_count": entrepreneurship_count,
        "total_progressed_unique": total_progressed_unique,
        "placement_rate_pct": min(placement_rate_pct, 100.0),
        "progression_rate_pct": min(progression_rate_pct, 100.0),
        "salary_metrics": {
            "highest_ctc_lpa": highest_ctc,
            "average_ctc_lpa": avg_ctc,
            "median_ctc_lpa": median_ctc,
            "min_ctc_lpa": min_ctc,
        },
        "top_recruiters": top_recruiters,
        "offer_types": offer_types_count,
    }
