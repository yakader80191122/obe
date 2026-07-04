from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Assessment, Enrollment, Mark, Question, Student
from app.schemas.marks import (
    MarkCell, MarkGridOut, MarksBulkIn, MarksBulkResult, QuestionCell, StudentCell,
)
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["marks"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


async def _questions_of(session, assessment_id, tenant_id) -> dict[int, Question]:
    rows = (await session.execute(
        scoped(select(Question), Question, tenant_id)
        .where(Question.assessment_id == assessment_id)
    )).scalars().all()
    return {q.id: q for q in rows}


async def _enrolled_ids(session, course_id, tenant_id) -> set[int]:
    rows = (await session.execute(
        scoped(select(Enrollment.student_id), Enrollment, tenant_id)
        .where(Enrollment.course_id == course_id)
    )).scalars().all()
    return set(rows)


@router.post("/assessments/{assessment_id}/marks", response_model=MarksBulkResult)
async def upsert_marks(assessment_id: int, body: MarksBulkIn,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> MarksBulkResult:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    questions = await _questions_of(session, assessment_id, tenant_id)
    enrolled = await _enrolled_ids(session, assessment.course_id, tenant_id)
    for item in body.items:
        q = questions.get(item.question_id)
        if q is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND,
                                f"Question {item.question_id} not in this assessment")
        if item.student_id not in enrolled:
            raise HTTPException(status.HTTP_404_NOT_FOUND,
                                f"Student {item.student_id} not enrolled in this course")
        if item.marks > q.max_marks:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                                f"Marks {item.marks} exceed max {q.max_marks}")
    count = 0
    for item in body.items:
        existing = (await session.execute(
            scoped(select(Mark), Mark, tenant_id)
            .where(Mark.question_id == item.question_id,
                   Mark.student_id == item.student_id)
        )).scalar_one_or_none()
        if existing is not None:
            existing.marks = item.marks
        else:
            session.add(Mark(question_id=item.question_id, student_id=item.student_id,
                             marks=item.marks, tenant_id=tenant_id))
        count += 1
    await session.commit()
    return MarksBulkResult(upserted=count)


@router.get("/assessments/{assessment_id}/marks", response_model=MarkGridOut)
async def marks_grid(assessment_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> MarkGridOut:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    questions = list((await _questions_of(session, assessment_id, tenant_id)).values())
    questions.sort(key=lambda q: q.id)
    students = (await session.execute(
        scoped(select(Student), Student, tenant_id)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .where(Enrollment.course_id == assessment.course_id)
        .order_by(Student.roll_no)
    )).scalars().all()
    q_ids = [q.id for q in questions]
    marks = []
    if q_ids:
        marks = (await session.execute(
            scoped(select(Mark), Mark, tenant_id).where(Mark.question_id.in_(q_ids))
        )).scalars().all()
    return MarkGridOut(
        questions=[QuestionCell.model_validate(q) for q in questions],
        students=[StudentCell.model_validate(s) for s in students],
        marks=[MarkCell.model_validate(m) for m in marks],
    )
