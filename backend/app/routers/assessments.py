from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import (
    CO, Assessment, Course, Enrollment, Mark, Question, Rubric, RubricCriterion, Student, User,
)
from app.schemas.assessment import (
    AssessmentIn, AssessmentOut, PerformanceLevel, QuestionBatchIn, QuestionIn,
    QuestionOut, AssessmentUpdate, RubricEvaluationCell, RubricEvaluationCriterionOut,
    RubricEvaluationGridOut, StudentOut,
)
from app.tenancy import get_tenant_id, require_course_access, require_owned, require_roles, scoped
from sqlalchemy.orm import selectinload

router = APIRouter(tags=["assessments"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


@router.post("/courses/{course_id}/assessments", response_model=AssessmentOut,
             status_code=status.HTTP_201_CREATED)
async def create_assessment(course_id: int, body: AssessmentIn,
                            tenant_id: int = Depends(get_tenant_id),
                            session: AsyncSession = Depends(get_session),
                            user: User = Depends(_staff)) -> Assessment:
    await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course_id, user, tenant_id)

    # Check for duplicate assessment name and term in this course
    existing = (await session.execute(
        scoped(select(Assessment), Assessment, tenant_id)
        .where(Assessment.course_id == course_id, Assessment.name == body.name, Assessment.term == body.term)
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"An assessment named '{body.name}' already exists for term '{body.term}' in this course."
        )
    
    comp_type = body.component_type
    if body.rubric_id and not comp_type:
        r = (await session.execute(
            scoped(select(Rubric), Rubric, tenant_id).where(Rubric.id == body.rubric_id)
        )).scalar_one_or_none()
        if r and r.component_type:
            comp_type = r.component_type

    row = Assessment(
        course_id=course_id, 
        kind=body.kind, 
        name=body.name,
        term=body.term, 
        rubric_id=body.rubric_id,
        component_type=comp_type,
        duration=body.duration,
        instructions=body.instructions,
        tenant_id=tenant_id
    )
    session.add(row)
    await session.flush()

    if body.rubric_id:
        # Verify rubric ownership and load criteria
        await require_owned(session, Rubric, body.rubric_id, tenant_id)
        stmt = select(Rubric).where(Rubric.id == body.rubric_id).options(selectinload(Rubric.criteria))
        rubric_with_crit = (await session.execute(stmt)).scalar()
        
        # Populate questions from criteria safely
        if rubric_with_crit and rubric_with_crit.criteria:
            # Pre-fetch first available CO for fallback if criterion CO doesn't exist or match
            first_co_stmt = scoped(select(CO), CO, tenant_id).where(CO.course_id == course_id)
            default_co = (await session.execute(first_co_stmt)).scalars().first()

            for idx, criterion in enumerate(rubric_with_crit.criteria, start=1):
                co_to_use_id = None
                if criterion.co_id:
                    crit_co = (await session.execute(
                        scoped(select(CO), CO, tenant_id).where(CO.id == criterion.co_id)
                    )).scalar_one_or_none()

                    if crit_co:
                        if crit_co.course_id != course_id:
                            # Look up a CO in the current course with the same code (e.g. "CO1")
                            same_code_stmt = select(CO).where(CO.course_id == course_id, CO.code == crit_co.code)
                            matching_co = (await session.execute(same_code_stmt)).scalar()
                            co_to_use_id = matching_co.id if matching_co else (default_co.id if default_co else None)
                        else:
                            co_to_use_id = criterion.co_id

                if not co_to_use_id:
                    if default_co:
                        co_to_use_id = default_co.id
                    else:
                        raise HTTPException(
                            status.HTTP_400_BAD_REQUEST,
                            "Course has no Course Outcomes (COs) defined to map rubric criteria."
                        )

                crit_name = criterion.name if criterion.name else f"Criterion {idx}"
                q_number = crit_name[:110]
                if len(rubric_with_crit.criteria) > 1:
                    q_number = f"{q_number}_{idx}"

                q = Question(
                    assessment_id=row.id,
                    co_id=co_to_use_id,
                    number=q_number,
                    max_marks=criterion.max_marks,
                    bloom=criterion.bloom,
                    text=criterion.description,
                    tenant_id=tenant_id
                )
                session.add(q)
                
    await session.commit()
    await session.refresh(row)
    return row


@router.get("/courses/{course_id}/assessments", response_model=list[AssessmentOut])
async def list_assessments(course_id: int,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           user: User = Depends(_staff)) -> list[Assessment]:
    await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course_id, user, tenant_id)
    stmt = (scoped(select(Assessment), Assessment, tenant_id)
            .where(Assessment.course_id == course_id).order_by(Assessment.id))
    return list((await session.execute(stmt)).scalars().all())


@router.post("/assessments/{assessment_id}/questions", response_model=QuestionOut,
             status_code=status.HTTP_201_CREATED)
async def create_question(assessment_id: int, body: QuestionIn,
                          tenant_id: int = Depends(get_tenant_id),
                          session: AsyncSession = Depends(get_session),
                          user: User = Depends(_staff)) -> Question:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    co = await require_owned(session, CO, body.co_id, tenant_id)
    if co.course_id != assessment.course_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "CO not in assessment's course")
    row = Question(
        assessment_id=assessment_id, 
        co_id=body.co_id, 
        number=body.number,
        max_marks=body.max_marks, 
        bloom=body.bloom, 
        text=body.text,
        section=body.section,
        choice_group=body.choice_group,
        unit=body.unit,
        tenant_id=tenant_id
    )
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row


@router.get("/assessments/{assessment_id}/questions", response_model=list[QuestionOut])
async def list_questions(assessment_id: int,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         user: User = Depends(_staff)) -> list[Question]:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    stmt = (scoped(select(Question), Question, tenant_id)
            .where(Question.assessment_id == assessment_id).order_by(Question.id))
    return list((await session.execute(stmt)).scalars().all())


@router.get("/assessments/{assessment_id}", response_model=AssessmentOut)
async def get_assessment(assessment_id: int,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         user: User = Depends(_staff)) -> Assessment:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    return assessment


@router.delete("/assessments/{assessment_id}/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_question(assessment_id: int, question_id: int,
                          tenant_id: int = Depends(get_tenant_id),
                          session: AsyncSession = Depends(get_session),
                          user: User = Depends(_staff)):
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    question = await require_owned(session, Question, question_id, tenant_id)
    if question.assessment_id != assessment_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Question not in this assessment")
    await session.delete(question)
    await session.commit()


@router.put("/assessments/{assessment_id}", response_model=AssessmentOut)
async def update_assessment(assessment_id: int, body: AssessmentUpdate,
                            tenant_id: int = Depends(get_tenant_id),
                            session: AsyncSession = Depends(get_session),
                            user: User = Depends(_staff)) -> Assessment:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    
    if body.name is not None:
        assessment.name = body.name
    if body.term is not None:
        assessment.term = body.term
    if body.component_type is not None:
        assessment.component_type = body.component_type
    if body.duration is not None:
        assessment.duration = body.duration
    if body.instructions is not None:
        assessment.instructions = body.instructions
        
    await session.commit()
    await session.refresh(assessment)
    return assessment


@router.get("/assessments/{assessment_id}/rubric-grid", response_model=RubricEvaluationGridOut)
async def get_assessment_rubric_grid(
    assessment_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff),
) -> RubricEvaluationGridOut:
    """Retrieve full criteria-based evaluation grid for an assessment with performance levels and current student scores."""
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)

    rubric = None
    rubric_name = None
    crit_map: dict[str, RubricCriterion] = {}
    if assessment.rubric_id:
        r_stmt = (
            scoped(select(Rubric), Rubric, tenant_id)
            .where(Rubric.id == assessment.rubric_id)
            .options(selectinload(Rubric.criteria))
        )
        rubric = (await session.execute(r_stmt)).scalar()
        if rubric:
            rubric_name = rubric.name
            crit_map = {c.name: c for c in rubric.criteria}

    # Fetch questions for this assessment
    q_stmt = (
        scoped(select(Question), Question, tenant_id)
        .where(Question.assessment_id == assessment_id)
        .order_by(Question.id)
    )
    questions = (await session.execute(q_stmt)).scalars().all()

    # Fetch COs for this course
    cos = (await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == assessment.course_id)
    )).scalars().all()
    co_dict = {c.id: c.code for c in cos}

    # Build criteria
    criteria_out: list[RubricEvaluationCriterionOut] = []
    for q in questions:
        matched_crit = crit_map.get(q.number)
        perf_levels = []
        desc = q.text
        if matched_crit:
            desc = matched_crit.description or desc
            if matched_crit.performance_levels:
                perf_levels = [PerformanceLevel(**pl) for pl in matched_crit.performance_levels]
        
        if not perf_levels:
            perf_levels = [
                PerformanceLevel(level=4, title="Exemplary", percentage=100.0, description="Demonstrates comprehensive mastery; fulfills all advanced technical benchmarks."),
                PerformanceLevel(level=3, title="Proficient", percentage=75.0, description="Meets expected outcomes; sound methodology with minor non-critical gaps."),
                PerformanceLevel(level=2, title="Developing", percentage=50.0, description="Partial comprehension; incomplete methodology; requires faculty guidance."),
                PerformanceLevel(level=1, title="Novice", percentage=25.0, description="Lacks basic technical understanding; erroneous execution or incomplete work."),
            ]

        criteria_out.append(RubricEvaluationCriterionOut(
            id=matched_crit.id if matched_crit else q.id,
            question_id=q.id,
            name=q.number,
            description=desc,
            max_marks=q.max_marks,
            co_id=q.co_id,
            co_code=co_dict.get(q.co_id, f"CO{q.co_id}"),
            bloom=q.bloom,
            performance_levels=perf_levels,
        ))

    # Fetch enrolled students
    students = list((await session.execute(
        scoped(select(Student), Student, tenant_id)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .where(Enrollment.course_id == assessment.course_id, Enrollment.term == assessment.term)
        .distinct()
        .order_by(Student.roll_no)
    )).scalars().all())

    # Fetch marks
    q_ids = [q.id for q in questions]
    marks_out: list[RubricEvaluationCell] = []
    if q_ids:
        mark_rows = (await session.execute(
            scoped(select(Mark), Mark, tenant_id).where(Mark.question_id.in_(q_ids))
        )).scalars().all()
        q_map = {q.id: q for q in questions}
        for m in mark_rows:
            q_ref = q_map.get(m.question_id)
            lvl = None
            if q_ref and q_ref.max_marks > 0:
                pct = (m.marks / q_ref.max_marks) * 100.0
                if pct >= 85:
                    lvl = 4
                elif pct >= 70:
                    lvl = 3
                elif pct >= 50:
                    lvl = 2
                else:
                    lvl = 1
            marks_out.append(RubricEvaluationCell(
                question_id=m.question_id,
                student_id=m.student_id,
                marks=m.marks,
                level=lvl,
            ))

    return RubricEvaluationGridOut(
        assessment_id=assessment.id,
        assessment_name=assessment.name,
        component_type=assessment.component_type or (rubric.component_type if rubric else None),
        rubric_id=assessment.rubric_id,
        rubric_name=rubric_name,
        criteria=criteria_out,
        students=[StudentOut.model_validate(s) for s in students],
        marks=marks_out,
    )


@router.post("/assessments/{assessment_id}/questions/batch", response_model=list[QuestionOut])
async def batch_save_questions(assessment_id: int, body: list[QuestionBatchIn],
                               tenant_id: int = Depends(get_tenant_id),
                               session: AsyncSession = Depends(get_session),
                               user: User = Depends(_staff)) -> list[Question]:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    
    co_ids = {q.co_id for q in body}
    if co_ids:
        cos = (await session.execute(
            scoped(select(CO), CO, tenant_id).where(CO.id.in_(co_ids))
        )).scalars().all()
        co_map = {c.id: c for c in cos}
        for co_id in co_ids:
            co = co_map.get(co_id)
            if not co or co.course_id != assessment.course_id:
                raise HTTPException(status.HTTP_404_NOT_FOUND, f"CO {co_id} not found in this course")
                
    existing_stmt = scoped(select(Question), Question, tenant_id).where(Question.assessment_id == assessment_id)
    existing_questions = (await session.execute(existing_stmt)).scalars().all()
    existing_map = {q.id: q for q in existing_questions}
    
    incoming_ids = {q.id for q in body if q.id is not None}
    
    # 1. Delete questions that are no longer in the incoming list
    for eq in existing_questions:
        if eq.id not in incoming_ids:
            await session.delete(eq)
            
    # 2. Update existing questions and insert new ones
    for q_in in body:
        if q_in.id is not None and q_in.id in existing_map:
            q = existing_map[q_in.id]
            q.co_id = q_in.co_id
            q.number = q_in.number
            q.max_marks = q_in.max_marks
            q.bloom = q_in.bloom
            q.text = q_in.text
            q.section = q_in.section
            q.choice_group = q_in.choice_group
            q.unit = q_in.unit
        else:
            q = Question(
                assessment_id=assessment_id,
                co_id=q_in.co_id,
                number=q_in.number,
                max_marks=q_in.max_marks,
                bloom=q_in.bloom,
                text=q_in.text,
                section=q_in.section,
                choice_group=q_in.choice_group,
                unit=q_in.unit,
                tenant_id=tenant_id
            )
            session.add(q)
            
    await session.commit()
    
    stmt = (scoped(select(Question), Question, tenant_id)
            .where(Question.assessment_id == assessment_id).order_by(Question.id))
    return list((await session.execute(stmt)).scalars().all())

