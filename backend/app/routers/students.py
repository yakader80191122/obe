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


@router.get("/students", response_model=list[StudentOut])
async def list_all_students(
    search: str | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.IQAC, Role.HOD, Role.FACULTY, perm="sis.profiles.view")),
) -> list[Student]:
    stmt = scoped(select(Student), Student, tenant_id)
    if search:
        stmt = stmt.where(Student.roll_no.ilike(f"%{search}%") | Student.name.ilike(f"%{search}%"))
    stmt = stmt.order_by(Student.roll_no)
    return list((await session.execute(stmt)).scalars().all())


@router.get("/org/programs/{program_id}/active-roster")
async def get_active_roster(program_id: int,
                            term: str | None = None,
                            tenant_id: int = Depends(get_tenant_id),
                            session: AsyncSession = Depends(get_session),
                            _: object = Depends(_staff)):
    from app.models import Course, Enrollment
    
    regs = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id)
        .where(Regulation.program_id == program_id)
    )).scalars().all()
    
    reg_ids = [r.id for r in regs]
    if not reg_ids:
        return []
        
    students = (await session.execute(
        scoped(select(Student), Student, tenant_id)
        .where(Student.regulation_id.in_(reg_ids))
        .order_by(Student.roll_no)
    )).scalars().all()
    
    enroll_stmt = scoped(select(Enrollment), Enrollment, tenant_id)
    if term:
        enroll_stmt = enroll_stmt.where(Enrollment.term == term)
    enrollments = (await session.execute(enroll_stmt)).scalars().all()
    
    student_enrollments = {}
    for e in enrollments:
        student_enrollments.setdefault(e.student_id, []).append(e.course_id)
        
    courses = (await session.execute(
        scoped(select(Course), Course, tenant_id)
        .where(Course.regulation_id.in_(reg_ids))
    )).scalars().all()
    
    course_semesters = {c.id: c.semester for c in courses}
    
    out = []
    for s in students:
        enrolled_courses = student_enrollments.get(s.id, [])
        student_sems = sorted(list(set(
            course_semesters[c_id]
            for c_id in enrolled_courses
            if course_semesters.get(c_id) is not None
        )))
        active_sem = student_sems[-1] if student_sems else None
        past_sems = [sem for sem in student_sems if sem < active_sem] if active_sem else []
        
        reg_year = next((r.year for r in regs if r.id == s.regulation_id), None)
        b_year = reg_year
        if s.roll_no and len(s.roll_no) >= 2 and s.roll_no[:2].isdigit():
            b_year = 2000 + int(s.roll_no[:2])

        out.append({
            "id": s.id,
            "roll_no": s.roll_no,
            "name": s.name,
            "email": s.email or f"{s.roll_no.lower()}@crescent.edu",
            "phone": s.phone or "+91 98765 43210",
            "regulation_id": s.regulation_id,
            "active_semester": active_sem,
            "past_semesters": past_sems,
            "enrolled_course_ids": enrolled_courses,
            "batch_year": b_year
        })
        
    return out

