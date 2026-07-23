from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Regulation, Student
from app.schemas.assessment import StudentIn, StudentOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["students"])
_staff = require_roles(Role.IQAC, Role.HOD)


@router.post("/regulations/{regulation_id}/students", response_model=StudentOut,
             status_code=status.HTTP_201_CREATED)
async def create_student(regulation_id: int, body: StudentIn,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         _: object = Depends(_staff)) -> Student:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    student = Student(regulation_id=regulation_id, roll_no=body.roll_no,
                      name=body.name, tenant_id=tenant_id)
    session.add(student)
    await session.commit()
    await session.refresh(student)
    return student


@router.post("/regulations/{regulation_id}/students/bulk", response_model=list[StudentOut],
             status_code=status.HTTP_201_CREATED)
async def bulk_create_students(regulation_id: int, body: list[StudentIn],
                               tenant_id: int = Depends(get_tenant_id),
                               session: AsyncSession = Depends(get_session),
                               _: object = Depends(_staff)) -> list[Student]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    students = []
    for s_data in body:
        student = Student(regulation_id=regulation_id, roll_no=s_data.roll_no,
                          name=s_data.name, tenant_id=tenant_id)
        session.add(student)
        students.append(student)
    await session.commit()
    for s in students:
        await session.refresh(s)
    return students


@router.get("/regulations/{regulation_id}/students", response_model=list[StudentOut])
async def list_students(regulation_id: int,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> list[Student]:
    stmt = (scoped(select(Student), Student, tenant_id)
            .where(Student.regulation_id == regulation_id).order_by(Student.roll_no))
    return list((await session.execute(stmt)).scalars().all())
