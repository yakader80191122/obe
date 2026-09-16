from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_session
from app.enums import Bloom, Role
from app.models.assessment import Rubric, RubricCriterion
from app.models.courses import CO, Course
from app.models.user import User
from app.schemas.assessment import PerformanceLevel, RubricIn, RubricOut
from app.tenancy import get_tenant_id, require_course_access, require_owned, require_roles, scoped

router = APIRouter(prefix="/rubrics", tags=["rubrics"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)

DEFAULT_TEMPLATES = [
    {
        "component_type": "lab",
        "name": "Laboratory Experiment & Practical Viva",
        "description": "Criteria-based rubric for lab setup, execution, analytical calculations, and viva voce.",
        "criteria": [
            {
                "name": "Experiment Setup & Tool Handling",
                "description": "Safe, proficient setup of laboratory instruments/software environment.",
                "max_marks": 25.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Flawless setup, observes all safety protocols, operates equipment independently."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Correct setup with minor hesitation, adheres to safety standards."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Requires assistance with setup, basic compliance with safety rules."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Unable to configure setup without continuous supervision, neglects safety."}
                ]
            },
            {
                "name": "Execution, Data Acquisition & Result Analysis",
                "description": "Systematic execution, accurate data collection, error analysis, and graph plotting.",
                "max_marks": 35.0,
                "bloom": "k4",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Precise data acquisition, comprehensive error calculation, and insightful deductions."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Accurate measurements, valid results with standard deductions."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Minor experimental errors, incomplete data interpretation or graph labeling."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Inaccurate observations, unable to infer meaningful results."}
                ]
            },
            {
                "name": "Practical Viva Voce & Conceptual Defense",
                "description": "Oral questioning testing underlying theoretical principles and practical anomalies.",
                "max_marks": 25.0,
                "bloom": "k2",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Demonstrates deep conceptual understanding, articulates solutions confidently."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Answers core questions accurately, solid grasp of fundamental principles."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Answers basic questions only, struggles with application-oriented queries."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Unable to explain underlying concepts or procedures."}
                ]
            },
            {
                "name": "Lab Record & Timely Submission",
                "description": "Clarity, neatness, completeness of lab journal entries and timely submission.",
                "max_marks": 15.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Exceptionally neat, complete calculations and conclusions, submitted on time."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Complete and clear record with minor formatting issues, submitted on time."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Incomplete sections or delayed submission with justification."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Disorganized, missing substantial parts, unexcused late submission."}
                ]
            }
        ]
    },
    {
        "component_type": "project",
        "name": "Capstone / Design Project Evaluation",
        "description": "Comprehensive design project scoring grid spanning architecture, implementation, and defense.",
        "criteria": [
            {
                "name": "Problem Formulation & Literature Review",
                "description": "Clarity of engineering problem, identification of constraints, and review of state-of-the-art.",
                "max_marks": 20.0,
                "bloom": "k2",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Clearly formulated problem with realistic engineering constraints and exhaustive review."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Well-defined problem with adequate literature survey and clear objectives."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Broadly stated problem, shallow literature review with limited critical analysis."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Vague problem statement, missing relevant prior art and requirements."}
                ]
            },
            {
                "name": "System Architecture & Design Methodology",
                "description": "Architectural design, modularity, algorithmic choices, and engineering feasibility.",
                "max_marks": 25.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Robust, highly modular architecture with trade-off analysis and clear data flows."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Sound modular design with justified architectural choices and working specs."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Basic design with monolithic structure, limited exploration of alternatives."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Flawed design, unfeasible architecture or inappropriate methodology."}
                ]
            },
            {
                "name": "Implementation, Testing & Verification",
                "description": "Quality of code/prototype, validation against test cases, performance benchmarking.",
                "max_marks": 30.0,
                "bloom": "k4",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "High-quality, fully functional prototype with automated testing and thorough verification."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Functional implementation meeting core requirements with documented testing."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Partially working system with several unaddressed edge cases or bugs."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Non-working prototype, minimal implementation effort, no testing."}
                ]
            },
            {
                "name": "Project Viva & Live Demonstration",
                "description": "Defense of technical choices, team coordination, and live prototype demo.",
                "max_marks": 15.0,
                "bloom": "k5",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Impeccable demonstration, confident defense against challenging queries."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Smooth demonstration, clearly explains system behavior and design choices."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Demo experiences glitches, hesitant explanations of technical details."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Demo fails, unable to explain implementation details."}
                ]
            },
            {
                "name": "Report Documentation & Standards Compliance",
                "description": "Technical report formatting, citation ethics, user manual, and code commenting.",
                "max_marks": 10.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Publication-ready report, IEEE/standard formatting, zero plagiarism, exemplary code docs."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Well-structured report with proper citations and clear documentation."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Draft-quality report with formatting inconsistencies and sparse documentation."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Poorly written, missing essential sections or unacceptable citations."}
                ]
            }
        ]
    },
    {
        "component_type": "seminar",
        "name": "Technical Seminar & Oral Defense",
        "description": "Evaluation grid for contemporary technical topic seminars, visual presentation, and audience defense.",
        "criteria": [
            {
                "name": "Topic Relevance & Technical Depth",
                "description": "Depth of technical content, exploration of emerging technologies, and synthesis of research.",
                "max_marks": 30.0,
                "bloom": "k2",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Cutting-edge topic explored with exceptional depth and critical insight."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Relevant contemporary topic with thorough technical coverage."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Standard topic with superficial technical details."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Outdated topic or lacking technical substance."}
                ]
            },
            {
                "name": "Visual Presentation & Slide Architecture",
                "description": "Design aesthetics, visual diagrams, concise bulleting, and structured narrative flow.",
                "max_marks": 25.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Engaging visual diagrams, balanced typography, seamless conceptual flow."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Clear slides with informative graphics and organized structure."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Text-heavy slides with distracting formatting or low-res graphics."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Disorganized slides, unreadable text, copied verbatim from sources."}
                ]
            },
            {
                "name": "Oral Delivery & Communication Skills",
                "description": "Pacing, articulation, confidence, time management, and audience engagement.",
                "max_marks": 25.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Natural, charismatic delivery, perfect timing, compelling audience engagement."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Clear diction, good pace, finishes within allotted time window."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Monotone or rushed delivery, heavily reliant on notes, time overrun."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Inaudible or disorganized speech, severe timing violation."}
                ]
            },
            {
                "name": "Q&A Defense & Subject Mastery",
                "description": "Handling audience questions, analytical problem-solving, and defending conclusions.",
                "max_marks": 20.0,
                "bloom": "k4",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Answers complex queries authoritatively with concrete technical evidence."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Addresses queries accurately and demonstrates good domain command."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Answers basic questions only; evades deeper technical aspects."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Unable to answer questions related to the presented topic."}
                ]
            }
        ]
    },
    {
        "component_type": "internship",
        "name": "Industrial Internship & Field Training",
        "description": "Scoring grid assessing industry problem engagement, professionalism, report, and viva.",
        "criteria": [
            {
                "name": "Industrial Problem Solving & Technical Contribution",
                "description": "Application of engineering skills to solve real-world industry tasks.",
                "max_marks": 40.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Delivered high-impact solutions, praised by industry mentor, showed strong technical autonomy."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Successfully accomplished assigned engineering tasks with consistent quality."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Completed routine tasks only with frequent intervention from mentors."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Failed to complete assigned work or meet industry project milestones."}
                ]
            },
            {
                "name": "Professional Ethics, Discipline & Work Culture",
                "description": "Punctuality, teamwork, adherence to workplace safety, ethics, and corporate culture.",
                "max_marks": 20.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Exemplary attendance, proactive attitude, model team player and ethical conduct."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Punctual, reliable, adheres to company guidelines and team expectations."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Occasional punctuality issues or lapses in team communication."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Repeated unauthorized absence or non-compliance with organizational ethics."}
                ]
            },
            {
                "name": "Internship Report & Industrial Case Study",
                "description": "Comprehensive documentation of organizational profile, workflows, tasks, and outcomes.",
                "max_marks": 20.0,
                "bloom": "k2",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "In-depth industrial case study, meticulous formatting, signed mentor endorsements."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Clear overview of training activities, tools used, and key learning points."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Generic report describing company without substantial technical details of personal work."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Incomplete report, missing required signatures or verification logs."}
                ]
            },
            {
                "name": "Internship Viva Voce",
                "description": "Defending experiential learning, toolkits mastered, and industry takeaways.",
                "max_marks": 20.0,
                "bloom": "k4",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Articulates deep appreciation of industrial workflows, compares theory with practice insightfully."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Explains tools and responsibilities clearly during the interview."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Superficial understanding of the broader industrial context or process."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Unable to articulate personal contribution or tools used during the internship."}
                ]
            }
        ]
    },
    {
        "component_type": "viva",
        "name": "Comprehensive Viva-Voce Examination",
        "description": "Objective criteria grid for comprehensive oral examinations evaluating fundamentals and analytical thinking.",
        "criteria": [
            {
                "name": "Core Domain Fundamentals",
                "description": "Breadth and depth of essential course principles, laws, theorems, and concepts.",
                "max_marks": 40.0,
                "bloom": "k2",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Instantly recalls and accurately explains fundamental principles with relevant real-world examples."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Accurate grasp of core concepts with standard definitions and applications."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Partial recall, requires prompting on fundamental theorems or laws."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Unable to define core concepts or demonstrate basic domain literacy."}
                ]
            },
            {
                "name": "Analytical & Problem-Solving Reasoning",
                "description": "Applying principles to novel scenarios, troubleshooting, and comparative analysis.",
                "max_marks": 40.0,
                "bloom": "k4",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Dissects unseen problems systematically, offers optimal solutions, evaluates edge conditions."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Applies correct analytical approach and reaches valid conclusions for standard problems."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Identifies problem components but struggles to form coherent analytical solutions."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Incapable of applying principles to solve basic analytical scenarios."}
                ]
            },
            {
                "name": "Clarity of Technical Expression & Defense",
                "description": "Conciseness, technical vocabulary, composure under pressure, and precision.",
                "max_marks": 20.0,
                "bloom": "k3",
                "performance_levels": [
                    {"level": 4, "title": "Exemplary", "percentage": 100.0, "description": "Uses precise terminology, expresses complex thoughts succinctly, remains poised and confident."},
                    {"level": 3, "title": "Proficient", "percentage": 75.0, "description": "Clear communication with standard technical vocabulary and confident demeanor."},
                    {"level": 2, "title": "Developing", "percentage": 50.0, "description": "Hesitant delivery, uses informal or imprecise terminology to describe technical concepts."},
                    {"level": 1, "title": "Novice", "percentage": 25.0, "description": "Disjointed responses, defensive or non-responsive under questioning."}
                ]
            }
        ]
    }
]


class TemplateInstantiationIn(BaseModel):
    component_type: str
    course_id: int
    custom_name: str | None = None


@router.get("/templates/defaults")
async def get_default_templates(
    _: object = Depends(_staff),
):
    """Return ready-to-use standard NBA/NAAC compliant rubric templates for non-written components."""
    return DEFAULT_TEMPLATES


@router.post("/from-template", response_model=RubricOut, status_code=status.HTTP_201_CREATED)
async def instantiate_template(
    body: TemplateInstantiationIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
):
    """Quick-instantiate a standard NBA rubric template directly for a specific course with automatic CO binding."""
    await require_owned(session, Course, body.course_id, tenant_id)
    await require_course_access(session, body.course_id, user, tenant_id)

    tpl = next((t for t in DEFAULT_TEMPLATES if t["component_type"] == body.component_type.lower()), None)
    if not tpl:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Template for component type '{body.component_type}' not found. Available: lab, project, seminar, internship, viva.",
        )

    # Fetch course COs
    cos = (await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == body.course_id).order_by(CO.id)
    )).scalars().all()
    if not cos:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Course has no defined Course Outcomes (COs). Please define COs before instantiating a rubric.",
        )

    rubric_name = body.custom_name.strip() if body.custom_name else tpl["name"]
    # Ensure uniqueness
    dup_stmt = scoped(select(Rubric), Rubric, tenant_id).where(Rubric.name == rubric_name)
    existing = (await session.execute(dup_stmt)).scalar_one_or_none()
    if existing:
        rubric_name = f"{rubric_name} ({len(cos)} COs)"
        dup2 = (await session.execute(
            scoped(select(Rubric), Rubric, tenant_id).where(Rubric.name == rubric_name)
        )).scalar_one_or_none()
        if dup2:
            import time
            rubric_name = f"{rubric_name} - {int(time.time())}"

    rubric = Rubric(
        name=rubric_name,
        description=tpl["description"],
        component_type=tpl["component_type"],
        tenant_id=tenant_id,
    )
    session.add(rubric)
    await session.flush()

    # Map criteria onto COs round-robin
    for i, c in enumerate(tpl["criteria"]):
        target_co = cos[i % len(cos)]
        crit = RubricCriterion(
            rubric_id=rubric.id,
            co_id=target_co.id,
            name=c["name"],
            description=c.get("description"),
            max_marks=c["max_marks"],
            bloom=Bloom(c["bloom"]),
            performance_levels=c.get("performance_levels"),
            tenant_id=tenant_id,
        )
        session.add(crit)

    await session.commit()

    stmt = select(Rubric).where(Rubric.id == rubric.id).options(selectinload(Rubric.criteria))
    res = await session.execute(stmt)
    return res.scalar()


@router.get("", response_model=list[RubricOut])
async def list_rubrics(
    component_type: str | None = Query(None, description="Filter by component type (lab, project, seminar, internship, viva)"),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    stmt = (
        scoped(select(Rubric), Rubric, tenant_id)
        .options(selectinload(Rubric.criteria))
        .order_by(Rubric.id.desc())
    )
    if component_type:
        stmt = stmt.where(Rubric.component_type == component_type.lower())
    res = await session.execute(stmt)
    return res.scalars().all()


@router.post("", response_model=RubricOut, status_code=status.HTTP_201_CREATED)
async def create_rubric(
    body: RubricIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    # Check if duplicate name exists
    dup_stmt = scoped(select(Rubric), Rubric, tenant_id).where(Rubric.name == body.name)
    dup = (await session.execute(dup_stmt)).scalar()
    if dup:
        raise HTTPException(status_code=409, detail=f"Rubric template with name '{body.name}' already exists.")

    rubric = Rubric(
        name=body.name,
        description=body.description,
        component_type=body.component_type.lower() if body.component_type else None,
        tenant_id=tenant_id,
    )
    session.add(rubric)
    await session.flush()

    # Add criteria
    for c in body.criteria:
        levels_data = [l.model_dump() for l in c.performance_levels] if c.performance_levels else None
        crit = RubricCriterion(
            rubric_id=rubric.id,
            co_id=c.co_id,
            name=c.name,
            description=c.description,
            max_marks=c.max_marks,
            bloom=c.bloom,
            performance_levels=levels_data,
            tenant_id=tenant_id,
        )
        session.add(crit)

    await session.commit()

    stmt = select(Rubric).where(Rubric.id == rubric.id).options(selectinload(Rubric.criteria))
    res = await session.execute(stmt)
    return res.scalar()


@router.delete("/{rubric_id}", status_code=204)
async def delete_rubric(
    rubric_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    stmt = scoped(select(Rubric), Rubric, tenant_id).where(Rubric.id == rubric_id)
    rubric = (await session.execute(stmt)).scalar()
    if not rubric:
        raise HTTPException(status_code=404, detail="Rubric not found")

    await session.delete(rubric)
    await session.commit()
