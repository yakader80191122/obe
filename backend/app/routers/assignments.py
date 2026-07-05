from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Course, CourseAssignment, User
from app.schemas.access import CourseAssignmentIn, CourseAssignmentOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["assignments"])
_managers = require_roles(Role.IQAC, Role.HOD)
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


@router.post("/courses/{course_id}/faculty", response_model=CourseAssignmentOut,
             status_code=status.HTTP_201_CREATED)
async def assign_faculty(course_id: int, body: CourseAssignmentIn,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         _: object = Depends(_managers)) -> CourseAssignmentOut:
    await require_owned(session, Course, course_id, tenant_id)
    user = (await session.execute(
        select(User).where(User.id == body.user_id, User.college_id == tenant_id)
    )).scalar_one_or_none()
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.role != Role.FACULTY:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "User is not faculty")
    existing = (await session.execute(
        scoped(select(CourseAssignment), CourseAssignment, tenant_id)
        .where(CourseAssignment.course_id == course_id,
               CourseAssignment.user_id == body.user_id)
    )).scalar_one_or_none()
    row = existing or CourseAssignment(user_id=body.user_id, course_id=course_id,
                                       tenant_id=tenant_id)
    if existing is None:
        session.add(row)
        await session.commit()
        await session.refresh(row)
    return CourseAssignmentOut(id=row.id, user_id=user.id, email=user.email)


@router.get("/courses/{course_id}/faculty", response_model=list[CourseAssignmentOut])
async def list_faculty(course_id: int,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> list[CourseAssignmentOut]:
    await require_owned(session, Course, course_id, tenant_id)
    rows = (await session.execute(
        scoped(select(CourseAssignment, User.email), CourseAssignment, tenant_id)
        .join(User, User.id == CourseAssignment.user_id)
        .where(CourseAssignment.course_id == course_id).order_by(CourseAssignment.id)
    )).all()
    return [CourseAssignmentOut(id=a.id, user_id=a.user_id, email=email) for a, email in rows]


@router.delete("/courses/{course_id}/faculty/{user_id}",
               status_code=status.HTTP_204_NO_CONTENT)
async def unassign_faculty(course_id: int, user_id: int,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           _: object = Depends(_managers)) -> Response:
    await require_owned(session, Course, course_id, tenant_id)
    row = (await session.execute(
        scoped(select(CourseAssignment), CourseAssignment, tenant_id)
        .where(CourseAssignment.course_id == course_id,
               CourseAssignment.user_id == user_id)
    )).scalar_one_or_none()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Assignment not found")
    await session.delete(row)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
