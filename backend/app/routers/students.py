from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import ApprovalState, Role
from app.models import ApprovalWorkflow, Regulation, Student, User
from app.schemas.assessment import StudentIn, StudentOut
from app.services.workflow import get_or_create_workflow
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["students"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY, Role.MODULE_COORDINATOR, Role.BOS)


async def _enrich_students_with_workflow(session: AsyncSession, students: list[Student], tenant_id: int) -> list[StudentOut]:
    if not students:
        return []
    s_ids = [s.id for s in students]
    wf_stmt = (
        scoped(select(ApprovalWorkflow), ApprovalWorkflow, tenant_id)
        .where(ApprovalWorkflow.entity_type == "student", ApprovalWorkflow.entity_id.in_(s_ids))
    )
    workflows = (await session.execute(wf_stmt)).scalars().all()
    wf_map = {wf.entity_id: wf.current_state.value for wf in workflows}

    out = []
    for s in students:
        status_val = wf_map.get(s.id, ApprovalState.BOS_APPROVED.value)
        out.append(
            StudentOut(
                id=s.id,
                regulation_id=s.regulation_id,
                roll_no=s.roll_no,
                name=s.name,
                email=s.email,
                phone=s.phone,
                approval_status=status_val,
            )
        )
    return out


@router.post("/regulations/{regulation_id}/students", response_model=StudentOut,
             status_code=status.HTTP_201_CREATED)
async def create_student(regulation_id: int, body: StudentIn,
                         tenant_id: int = Depends(get_tenant_id),
                         session: AsyncSession = Depends(get_session),
                         user: User = Depends(_staff)) -> StudentOut:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    student = Student(
        regulation_id=regulation_id,
        roll_no=body.roll_no,
        name=body.name,
        email=body.email,
        phone=body.phone,
        tenant_id=tenant_id,
    )
    session.add(student)
    await session.commit()
    await session.refresh(student)

    # Role-based workflow state: Faculty submission goes to SUBMITTED; HOD/IQAC is auto-approved
    initial_state = ApprovalState.SUBMITTED if user.role == Role.FACULTY else ApprovalState.BOS_APPROVED
    await get_or_create_workflow(
        session,
        tenant_id=tenant_id,
        entity_type="student",
        entity_id=student.id,
        default_state=initial_state,
    )

    return StudentOut(
        id=student.id,
        regulation_id=student.regulation_id,
        roll_no=student.roll_no,
        name=student.name,
        email=student.email,
        phone=student.phone,
        approval_status=initial_state.value,
    )


@router.post("/regulations/{regulation_id}/students/bulk", response_model=list[StudentOut],
             status_code=status.HTTP_201_CREATED)
async def bulk_create_students(regulation_id: int, body: list[StudentIn],
                               tenant_id: int = Depends(get_tenant_id),
                               session: AsyncSession = Depends(get_session),
                               user: User = Depends(_staff)) -> list[StudentOut]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    initial_state = ApprovalState.SUBMITTED if user.role == Role.FACULTY else ApprovalState.BOS_APPROVED

    created = []
    for s_data in body:
        student = Student(
            regulation_id=regulation_id,
            roll_no=s_data.roll_no,
            name=s_data.name,
            email=s_data.email,
            phone=s_data.phone,
            tenant_id=tenant_id,
        )
        session.add(student)
        created.append(student)

    await session.commit()

    out = []
    for s in created:
        await session.refresh(s)
        await get_or_create_workflow(
            session,
            tenant_id=tenant_id,
            entity_type="student",
            entity_id=s.id,
            default_state=initial_state,
        )
        out.append(
            StudentOut(
                id=s.id,
                regulation_id=s.regulation_id,
                roll_no=s.roll_no,
                name=s.name,
                email=s.email,
                phone=s.phone,
                approval_status=initial_state.value,
            )
        )
    return out


@router.get("/regulations/{regulation_id}/students", response_model=list[StudentOut])
async def list_students(regulation_id: int,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> list[StudentOut]:
    stmt = (scoped(select(Student), Student, tenant_id)
            .where(Student.regulation_id == regulation_id).order_by(Student.roll_no))
    students = list((await session.execute(stmt)).scalars().all())
    return await _enrich_students_with_workflow(session, students, tenant_id)


@router.get("/students", response_model=list[StudentOut])
async def list_all_students(
    search: str | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(require_roles(Role.IQAC, Role.HOD, Role.FACULTY, Role.MODULE_COORDINATOR, Role.BOS, perm="sis.profiles.view")),
) -> list[StudentOut]:
    stmt = scoped(select(Student), Student, tenant_id)
    if search:
        stmt = stmt.where(Student.roll_no.ilike(f"%{search}%") | Student.name.ilike(f"%{search}%"))
    stmt = stmt.order_by(Student.roll_no)
    students = list((await session.execute(stmt)).scalars().all())
    return await _enrich_students_with_workflow(session, students, tenant_id)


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
    
    wf_stmt = (
        scoped(select(ApprovalWorkflow), ApprovalWorkflow, tenant_id)
        .where(ApprovalWorkflow.entity_type == "student", ApprovalWorkflow.entity_id.in_([s.id for s in students]))
    )
    workflows = (await session.execute(wf_stmt)).scalars().all()
    wf_map = {wf.entity_id: wf.current_state.value for wf in workflows}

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
            "batch_year": b_year,
            "approval_status": wf_map.get(s.id, "approved"),
        })
        
    return out

