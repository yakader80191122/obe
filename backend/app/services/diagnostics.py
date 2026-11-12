"""Diagnostics & Remediation AI Service

Computes question-level Bloom taxonomy failure heatmaps for at-risk students (<40%),
generates dual-view AI remediation action plans via LLM engine, and tracks
cross-semester progress across terms.
"""
import json
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.llm import LLMClient, NoProviderAvailable
from app.config import get_settings
from app.enums import Bloom
from app.models import Assessment, Course, Enrollment, Mark, Question, Student
from app.tenancy import scoped


@dataclass
class StudentBloomDeficit:
    student_id: int
    roll_no: str
    name: str
    overall_pct: float
    at_risk: bool
    bloom_scores: dict[str, float]  # Bloom enum value -> average pct
    low_topics: list[str] = field(default_factory=list)


@dataclass
class HeatmapReport:
    course_id: int
    course_code: str
    course_title: str
    total_students: int
    at_risk_count: int
    at_risk_students: list[dict[str, Any]]
    bloom_averages: dict[str, float]


_SYSTEM_REMEDIATION_PROMPT = (
    "You are an expert Outcome-Based Education (OBE) academic coordinator and remediation AI. "
    "Given a course diagnostics report showing students struggling at specific Bloom Taxonomy levels, "
    "generate a structured dual-view remediation plan in valid JSON format only.\n"
    "Keys required in JSON:\n"
    '1. "teacher_action_plan": list of concrete remedial teaching actions (e.g. "Schedule 2 extra tutorial classes on Logic & Formulas").\n'
    '2. "student_study_topics": list of key concepts to review.\n'
    '3. "student_practice_questions": list of sample practice questions with Bloom level tags.'
)


async def compute_course_heatmap(
    session: AsyncSession, course_id: int, tenant_id: int
) -> HeatmapReport:
    """Compute student-by-student Bloom level performance and flag <40% at-risk students."""
    # Fetch Course
    course_stmt = scoped(select(Course), Course, tenant_id).where(Course.id == course_id)
    course = (await session.execute(course_stmt)).scalar_one_or_none()
    if course is None:
        return HeatmapReport(
            course_id=course_id,
            course_code="",
            course_title="",
            total_students=0,
            at_risk_count=0,
            at_risk_students=[],
            bloom_averages={},
        )

    # Fetch Enrolled Students
    students_stmt = (
        scoped(select(Student), Student, tenant_id)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .where(Enrollment.course_id == course_id)
        .order_by(Student.roll_no)
    )
    students = list((await session.execute(students_stmt)).scalars().unique().all())

    # Fetch Assessments & Questions
    assessments_stmt = (
        scoped(select(Assessment), Assessment, tenant_id)
        .where(Assessment.course_id == course_id)
    )
    assessments = list((await session.execute(assessments_stmt)).scalars().all())
    assessment_ids = [a.id for a in assessments]

    questions: list[Question] = []
    if assessment_ids:
        q_stmt = (
            scoped(select(Question), Question, tenant_id)
            .where(Question.assessment_id.in_(assessment_ids))
        )
        questions = list((await session.execute(q_stmt)).scalars().all())

    q_map = {q.id: q for q in questions}
    q_ids = list(q_map.keys())

    # Fetch All Marks
    marks: list[Mark] = []
    if q_ids:
        m_stmt = scoped(select(Mark), Mark, tenant_id).where(Mark.question_id.in_(q_ids))
        marks = list((await session.execute(m_stmt)).scalars().all())

    # Map marks by (student_id, question_id)
    student_marks: dict[int, dict[int, float]] = {}
    for m in marks:
        student_marks.setdefault(m.student_id, {})[m.question_id] = m.marks

    # Fetch Attainment Config for target_pct threshold
    from app.services.attainment import config_for_regulation
    cfg = await config_for_regulation(session, tenant_id, course.regulation_id)
    target_pct = cfg.target_pct if cfg is not None else 60.0

    at_risk_list: list[dict[str, Any]] = []
    bloom_totals: dict[str, float] = {b.value: 0.0 for b in Bloom}
    bloom_maxes: dict[str, float] = {b.value: 0.0 for b in Bloom}

    for s in students:
        s_marks = student_marks.get(s.id, {})
        total_obtained = 0.0
        total_max = 0.0
        s_bloom_obtained: dict[str, float] = {b.value: 0.0 for b in Bloom}
        s_bloom_max: dict[str, float] = {b.value: 0.0 for b in Bloom}

        for q in questions:
            q_max = q.max_marks
            obtained = s_marks.get(q.id, 0.0)
            total_obtained += obtained
            total_max += q_max
            bloom_key = q.bloom.value
            s_bloom_obtained[bloom_key] += obtained
            s_bloom_max[bloom_key] += q_max

            bloom_totals[bloom_key] += obtained
            bloom_maxes[bloom_key] += q_max

        overall_pct = (total_obtained / total_max * 100.0) if total_max > 0 else 100.0

        s_bloom_pct: dict[str, float] = {}
        for b_key in s_bloom_obtained:
            b_max = s_bloom_max[b_key]
            if b_max > 0:
                s_bloom_pct[b_key] = round((s_bloom_obtained[b_key] / b_max) * 100.0, 1)

        # Flag as at-risk if overall score < target_pct or any Bloom level < target_pct
        has_bloom_deficit = any(pct < target_pct for pct in s_bloom_pct.values())
        at_risk = overall_pct < target_pct or has_bloom_deficit

        if at_risk:
            low_b = [b for b, pct in s_bloom_pct.items() if pct < target_pct]
            at_risk_list.append(
                {
                    "student_id": s.id,
                    "roll_no": s.roll_no,
                    "name": s.name,
                    "overall_pct": round(overall_pct, 1),
                    "bloom_scores": s_bloom_pct,
                    "weak_bloom_levels": low_b,
                }
            )

    bloom_averages: dict[str, float] = {}
    for b_key in bloom_totals:
        b_m = bloom_maxes[b_key]
        if b_m > 0:
            bloom_averages[b_key] = round((bloom_totals[b_key] / b_m) * 100.0, 1)

    return HeatmapReport(
        course_id=course_id,
        course_code=course.code,
        course_title=course.title,
        total_students=len(students),
        at_risk_count=len(at_risk_list),
        at_risk_students=at_risk_list,
        bloom_averages=bloom_averages,
    )


async def generate_remediation_plan(
    session: AsyncSession, course_id: int, tenant_id: int, client: LLMClient | None = None
) -> dict[str, Any]:
    """Generate dual-view AI remediation plan for a course with Bloom deficits."""
    heatmap = await compute_course_heatmap(session, course_id, tenant_id)
    if client is None:
        client = LLMClient(get_settings())

    prompt = (
        f"Course: {heatmap.course_code} - {heatmap.course_title}\n"
        f"Total Enrolled: {heatmap.total_students}\n"
        f"At-Risk Students (<40% score): {heatmap.at_risk_count}\n"
        f"Cohort Bloom Level Average Scores (%): {json.dumps(heatmap.bloom_averages)}\n"
        f"Sample At-Risk Student Deficits: {json.dumps(heatmap.at_risk_students[:5])}\n"
        "Generate a structured remediation plan."
    )

    from app.agent.co_generator import _clean_json

    try:
        raw_output, provider = await client.complete_json_raw(_SYSTEM_REMEDIATION_PROMPT, prompt)
        parsed = json.loads(_clean_json(raw_output))
        return {
            "course_id": course_id,
            "provider": provider,
            "teacher_action_plan": parsed.get("teacher_action_plan", []),
            "student_study_topics": parsed.get("student_study_topics", []),
            "student_practice_questions": parsed.get("student_practice_questions", []),
        }
    except (NoProviderAvailable, json.JSONDecodeError, KeyError):
        # Graceful fallback if no LLM provider is available
        weak_blooms = [b for b, pct in heatmap.bloom_averages.items() if pct < 50.0]
        return {
            "course_id": course_id,
            "provider": "fallback_rules_engine",
            "teacher_action_plan": [
                f"Schedule 2 extra tutorial classes focusing on weak Bloom levels ({', '.join(weak_blooms) or 'K3/K4'}).",
                "Conduct focused problem-solving sessions prior to end-term examinations.",
                "Provide step-by-step worked examples for low-scoring topics.",
            ],
            "student_study_topics": [
                "Fundamental definitions and core formulas (K1/K2)",
                "Applied problem solving and algorithm analysis (K3/K4)",
            ],
            "student_practice_questions": [
                {
                    "bloom": "K3",
                    "question": "Apply core principles to solve the sample step-by-step problem set.",
                },
                {
                    "bloom": "K4",
                    "question": "Analyze and compare the computational complexity of the two given methods.",
                },
            ],
        }


async def compute_student_progress(
    session: AsyncSession, student_id: int, tenant_id: int
) -> dict[str, Any]:
    """Compute student performance across terms/semesters to track remediation impact."""
    student_stmt = scoped(select(Student), Student, tenant_id).where(Student.id == student_id)
    student = (await session.execute(student_stmt)).scalar_one_or_none()
    if student is None:
        return {"student_id": student_id, "terms": []}

    # Fetch Enrollments
    enrollment_stmt = (
        scoped(select(Enrollment, Course), Enrollment, tenant_id)
        .join(Course, Course.id == Enrollment.course_id)
        .where(Enrollment.student_id == student_id)
        .order_by(Enrollment.term)
    )
    rows = (await session.execute(enrollment_stmt)).all()

    term_map: dict[str, list[dict[str, Any]]] = {}

    for enr, crs in rows:
        # Fetch assessments & student marks for this course
        a_stmt = (
            scoped(select(Assessment), Assessment, tenant_id)
            .where(Assessment.course_id == crs.id)
        )
        assessments = list((await session.execute(a_stmt)).scalars().all())
        a_ids = [a.id for a in assessments]

        obtained_total = 0.0
        max_total = 0.0

        if a_ids:
            q_stmt = (
                scoped(select(Question), Question, tenant_id)
                .where(Question.assessment_id.in_(a_ids))
            )
            questions = list((await session.execute(q_stmt)).scalars().all())
            q_ids = [q.id for q in questions]

            if q_ids:
                m_stmt = (
                    scoped(select(Mark), Mark, tenant_id)
                    .where(Mark.question_id.in_(q_ids), Mark.student_id == student_id)
                )
                marks = list((await session.execute(m_stmt)).scalars().all())
                m_dict = {m.question_id: m.marks for m in marks}
                for q in questions:
                    obtained_total += m_dict.get(q.id, 0.0)
                    max_total += q.max_marks

        pct = (obtained_total / max_total * 100.0) if max_total > 0 else 0.0

        term_map.setdefault(enr.term, []).append(
            {
                "course_id": crs.id,
                "course_code": crs.code,
                "course_title": crs.title,
                "score_pct": round(pct, 1),
            }
        )

    terms_summary = []
    for term, c_list in term_map.items():
        avg_score = sum(c["score_pct"] for c in c_list) / len(c_list) if c_list else 0.0
        terms_summary.append(
            {
                "term": term,
                "average_score_pct": round(avg_score, 1),
                "courses": c_list,
            }
        )

    return {
        "student_id": student.id,
        "roll_no": student.roll_no,
        "name": student.name,
        "terms": terms_summary,
    }
