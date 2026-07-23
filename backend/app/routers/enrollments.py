from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel

from app.db import get_session
from app.enums import Role
from app.models import Course, Enrollment, Student
from app.schemas.assessment import EnrollmentIn, EnrollmentOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["enrollments"])
_staff = require_roles(Role.IQAC, Role.HOD)


class BulkEnrollmentIn(BaseModel):
    student_ids: list[int]
    term: str


@router.post("/courses/{course_id}/enrollments", response_model=EnrollmentOut,
             status_code=status.HTTP_201_CREATED)
async def enroll(course_id: int, body: EnrollmentIn,
                 tenant_id: int = Depends(get_tenant_id),
                 session: AsyncSession = Depends(get_session),
                 _: object = Depends(_staff)) -> Enrollment:
    course = await require_owned(session, Course, course_id, tenant_id)
    student = await require_owned(session, Student, body.student_id, tenant_id)
    if student.regulation_id != course.regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student not in course's regulation")
    exists = (await session.execute(
        scoped(select(Enrollment), Enrollment, tenant_id)
        .where(Enrollment.student_id == body.student_id,
               Enrollment.course_id == course_id,
               Enrollment.term == body.term)
    )).scalar_one_or_none()
    if exists is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Already enrolled")
    row = Enrollment(student_id=body.student_id, course_id=course_id,
                     term=body.term, tenant_id=tenant_id)
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row


@router.post("/courses/{course_id}/enrollments/bulk", status_code=status.HTTP_201_CREATED)
async def enroll_bulk(course_id: int, body: BulkEnrollmentIn,
                      tenant_id: int = Depends(get_tenant_id),
                      session: AsyncSession = Depends(get_session),
                      _: object = Depends(_staff)):
    course = await require_owned(session, Course, course_id, tenant_id)
    
    enrolled_count = 0
    for s_id in body.student_ids:
        student = await require_owned(session, Student, s_id, tenant_id)
        if student.regulation_id != course.regulation_id:
            continue
        
        # Check duplicate
        exists = (await session.execute(
            scoped(select(Enrollment), Enrollment, tenant_id)
            .where(Enrollment.student_id == s_id,
                   Enrollment.course_id == course_id,
                   Enrollment.term == body.term)
        )).scalar_one_or_none()
        
        if exists is None:
            row = Enrollment(student_id=s_id, course_id=course_id,
                             term=body.term, tenant_id=tenant_id)
            session.add(row)
            enrolled_count += 1
            
    await session.commit()
    return {"status": "success", "enrolled_count": enrolled_count}


@router.get("/courses/{course_id}/enrollments", response_model=list[EnrollmentOut])
async def list_enrollments(course_id: int,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           _: object = Depends(_staff)) -> list[Enrollment]:
    await require_owned(session, Course, course_id, tenant_id)
    stmt = (scoped(select(Enrollment), Enrollment, tenant_id)
            .where(Enrollment.course_id == course_id).order_by(Enrollment.id))
    return list((await session.execute(stmt)).scalars().all())
