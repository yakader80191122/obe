from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import CO, Course, Regulation
from app.schemas.courses import COIn, COOut, CourseIn, CourseOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["courses"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


@router.post("/regulations/{regulation_id}/courses", response_model=CourseOut,
             status_code=status.HTTP_201_CREATED)
async def create_course(regulation_id: int, body: CourseIn,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> Course:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    course = Course(regulation_id=regulation_id, code=body.code, title=body.title,
                    credits=body.credits, part=body.part, semester=body.semester,
                    tenant_id=tenant_id)
    session.add(course)
    await session.commit()
    await session.refresh(course)
    return course


@router.get("/regulations/{regulation_id}/courses", response_model=list[CourseOut])
async def list_courses(regulation_id: int,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> list[Course]:
    stmt = (scoped(select(Course), Course, tenant_id)
            .where(Course.regulation_id == regulation_id).order_by(Course.id))
    return list((await session.execute(stmt)).scalars().all())


@router.get("/courses/{course_id}", response_model=CourseOut)
async def get_course(course_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> Course:
    return await require_owned(session, Course, course_id, tenant_id)


@router.post("/courses/{course_id}/cos", response_model=COOut,
             status_code=status.HTTP_201_CREATED)
async def create_co(course_id: int, body: COIn,
                    tenant_id: int = Depends(get_tenant_id),
                    session: AsyncSession = Depends(get_session),
                    _: object = Depends(_staff)) -> CO:
    await require_owned(session, Course, course_id, tenant_id)
    co = CO(course_id=course_id, code=body.code, statement=body.statement,
            bloom=body.bloom, tenant_id=tenant_id)
    session.add(co)
    await session.commit()
    await session.refresh(co)
    return co


@router.get("/courses/{course_id}/cos", response_model=list[COOut])
async def list_cos(course_id: int,
                   tenant_id: int = Depends(get_tenant_id),
                   session: AsyncSession = Depends(get_session),
                   _: object = Depends(_staff)) -> list[CO]:
    stmt = (scoped(select(CO), CO, tenant_id)
            .where(CO.course_id == course_id).order_by(CO.id))
    return list((await session.execute(stmt)).scalars().all())


@router.delete("/courses/{course_id}/cos/{co_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_co(course_id: int, co_id: int,
                    tenant_id: int = Depends(get_tenant_id),
                    session: AsyncSession = Depends(get_session),
                    _: object = Depends(_staff)):
    await require_owned(session, Course, course_id, tenant_id)
    co = await require_owned(session, CO, co_id, tenant_id)
    if co.course_id != course_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "CO not in this course")
    await session.delete(co)
    await session.commit()
