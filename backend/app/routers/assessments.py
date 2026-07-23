from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import CO, Assessment, Course, Question
from app.schemas.assessment import (
    AssessmentIn, AssessmentOut, QuestionIn, QuestionOut,
)
from app.tenancy import get_tenant_id, require_course_access, require_owned, require_roles, scoped
from app.models import User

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
    row = Assessment(course_id=course_id, kind=body.kind, name=body.name,
                     term=body.term, tenant_id=tenant_id)
    session.add(row)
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
    row = Question(assessment_id=assessment_id, co_id=body.co_id, number=body.number,
                   max_marks=body.max_marks, bloom=body.bloom, tenant_id=tenant_id)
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

