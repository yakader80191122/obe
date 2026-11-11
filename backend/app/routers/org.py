from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import AssessmentKind, Bloom, CoursePart, Role
from app.models import (
    CO,
    PO,
    PSO,
    Assessment,
    AttainmentConfig,
    College,
    Course,
    Department,
    Enrollment,
    Mark,
    PEO,
    Program,
    Question,
    Regulation,
    Student,
)
from app.models.org import infer_program_duration
from app.schemas.org import (
    DepartmentIn,
    DepartmentOut,
    DepartmentUpdateIn,
    ProgramIn,
    ProgramOut,
    ProgramUpdateIn,
    RegulationIn,
    RegulationOut,
)
from app.tenancy import get_tenant_id, require_roles, scoped

router = APIRouter(prefix="/org", tags=["org"])
_staff = require_roles(Role.IQAC, Role.HOD)
_read_staff = require_roles(Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY)


@router.post("/departments", response_model=DepartmentOut, status_code=status.HTTP_201_CREATED)
async def create_department(
    body: DepartmentIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Department:
    dept = Department(
        name=body.name,
        code=body.code,
        vision=body.vision,
        mission=body.mission,
        tenant_id=tenant_id,
    )
    session.add(dept)
    await session.commit()
    await session.refresh(dept)
    return dept


@router.patch("/departments/{department_id}", response_model=DepartmentOut)
async def update_department(
    department_id: int,
    body: DepartmentUpdateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Department:
    dept = (
        await session.execute(
            scoped(select(Department), Department, tenant_id).where(Department.id == department_id)
        )
    ).scalar_one_or_none()
    if dept is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Department not found")
    if body.name is not None:
        dept.name = body.name
    if body.code is not None:
        dept.code = body.code
    if body.vision is not None:
        dept.vision = body.vision
    if body.mission is not None:
        dept.mission = body.mission
    await session.commit()
    await session.refresh(dept)
    return dept


@router.get("/departments", response_model=list[DepartmentOut])
async def list_departments(
    page: int = 1,
    limit: int = 10,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_read_staff),
) -> list[Department]:
    offset = (page - 1) * limit
    stmt = (
        scoped(select(Department), Department, tenant_id)
        .order_by(Department.id)
        .offset(offset)
        .limit(limit)
    )
    result = await session.execute(stmt)
    return list(result.scalars().all())


@router.post("/programs", response_model=ProgramOut, status_code=status.HTTP_201_CREATED)
async def create_program(
    body: ProgramIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Program:
    dept = (
        await session.execute(
            scoped(select(Department), Department, tenant_id).where(Department.id == body.department_id)
        )
    ).scalar_one_or_none()
    if dept is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Department not found")
    prog = Program(
        name=body.name,
        department_id=body.department_id,
        level=body.level.upper() if body.level else "UG",
        degree=body.degree,
        duration_years=body.duration_years or infer_program_duration(body.level, body.degree),
        vision=body.vision,
        mission=body.mission,
        tenant_id=tenant_id,
    )
    session.add(prog)
    await session.commit()
    await session.refresh(prog)
    return prog


@router.patch("/programs/{program_id}", response_model=ProgramOut)
async def update_program(
    program_id: int,
    body: ProgramUpdateIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Program:
    prog = (
        await session.execute(
            scoped(select(Program), Program, tenant_id).where(Program.id == program_id)
        )
    ).scalar_one_or_none()
    if prog is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Program not found")
    if body.name is not None:
        prog.name = body.name
    if body.level is not None:
        prog.level = body.level.upper()
    if body.degree is not None:
        prog.degree = body.degree
    if body.duration_years is not None:
        prog.duration_years = body.duration_years
    if body.vision is not None:
        prog.vision = body.vision
    if body.mission is not None:
        prog.mission = body.mission
    await session.commit()
    await session.refresh(prog)
    return prog


@router.get("/programs", response_model=list[ProgramOut])
async def list_programs(
    page: int = 1,
    limit: int = 10,
    department_id: int | None = None,
    level: str | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_read_staff),
) -> list[Program]:
    offset = (page - 1) * limit
    stmt = scoped(select(Program), Program, tenant_id)
    if department_id is not None:
        stmt = stmt.where(Program.department_id == department_id)
    if level is not None:
        stmt = stmt.where(Program.level == level.upper())
    stmt = stmt.order_by(Program.id).offset(offset).limit(limit)
    result = await session.execute(stmt)
    return list(result.scalars().all())


@router.post("/regulations", response_model=RegulationOut, status_code=status.HTTP_201_CREATED)
async def create_regulation(
    body: RegulationIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> RegulationOut:
    prog = (
        await session.execute(
            scoped(select(Program), Program, tenant_id).where(Program.id == body.program_id)
        )
    ).scalar_one_or_none()
    if prog is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Program not found")
    reg = Regulation(program_id=body.program_id, code=body.code, year=body.year, tenant_id=tenant_id)
    session.add(reg)
    await session.commit()
    await session.refresh(reg)
    return RegulationOut(
        id=reg.id,
        program_id=reg.program_id,
        code=reg.code,
        year=reg.year,
        program_name=prog.name,
        level=prog.level,
        degree=prog.degree,
    )


@router.get("/regulations", response_model=list[RegulationOut])
async def list_regulations(
    page: int = 1,
    limit: int = 50,
    program_id: int | None = None,
    level: str | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_read_staff),
) -> list[RegulationOut]:
    offset = (page - 1) * limit
    stmt = (
        scoped(select(Regulation, Program), Regulation, tenant_id)
        .join(Program, Program.id == Regulation.program_id)
    )
    if program_id is not None:
        stmt = stmt.where(Regulation.program_id == program_id)
    if level is not None and level.strip():
        stmt = stmt.where(Program.level == level.strip().upper())
    stmt = stmt.order_by(Regulation.id.desc()).offset(offset).limit(limit)
    rows = (await session.execute(stmt)).all()
    results: list[RegulationOut] = []
    for reg, prog in rows:
        results.append(
            RegulationOut(
                id=reg.id,
                program_id=reg.program_id,
                code=reg.code,
                year=reg.year,
                program_name=prog.name,
                level=prog.level,
                degree=prog.degree,
            )
        )
    return results


@router.delete("/departments/{department_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_department(
    department_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    dept = (await session.execute(
        scoped(select(Department), Department, tenant_id).where(Department.id == department_id)
    )).scalar_one_or_none()
    if dept is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Department not found")
    await session.delete(dept)
    await session.commit()


@router.delete("/programs/{program_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_program(
    program_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    prog = (await session.execute(
        scoped(select(Program), Program, tenant_id).where(Program.id == program_id)
    )).scalar_one_or_none()
    if prog is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Program not found")
    await session.delete(prog)
    await session.commit()


@router.delete("/regulations/{regulation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_regulation(
    regulation_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    reg = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id).where(Regulation.id == regulation_id)
    )).scalar_one_or_none()
    if reg is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Regulation not found")
    await session.delete(reg)
    await session.commit()


@router.post("/seed", status_code=status.HTTP_201_CREATED)
async def seed_tenant_academic_data(
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
):
    """Bootstraps a complete demo academic structure for a college tenant."""
    # 1. Department
    dept = (
        await session.execute(
            scoped(select(Department), Department, tenant_id).where(Department.code == "CS")
        )
    ).scalar_one_or_none()
    if dept is None:
        dept = Department(name="Computer Science & Engineering", code="CS", tenant_id=tenant_id)
        session.add(dept)
        await session.flush()

    # 2. Program
    prog = (
        await session.execute(
            scoped(select(Program), Program, tenant_id).where(Program.department_id == dept.id)
        )
    ).scalar_one_or_none()
    if prog is None:
        prog = Program(name="B.Sc. Computer Science", department_id=dept.id, tenant_id=tenant_id)
        session.add(prog)
        await session.flush()

    # 3. Regulation
    reg = (
        await session.execute(
            scoped(select(Regulation), Regulation, tenant_id).where(Regulation.program_id == prog.id)
        )
    ).scalar_one_or_none()
    if reg is None:
        reg = Regulation(program_id=prog.id, code="RCS2024", year=2024, tenant_id=tenant_id)
        session.add(reg)
        await session.flush()

    # 4. Courses
    c1 = (
        await session.execute(
            scoped(select(Course), Course, tenant_id).where(Course.code == "CS101")
        )
    ).scalar_one_or_none()
    if c1 is None:
        c1 = Course(
            regulation_id=reg.id,
            code="CS101",
            title="Programming in Python",
            credits=4,
            part=CoursePart.MAJOR_CORE,
            semester=1,
            tenant_id=tenant_id,
        )
        session.add(c1)
        await session.flush()

    c2 = (
        await session.execute(
            scoped(select(Course), Course, tenant_id).where(Course.code == "CS102")
        )
    ).scalar_one_or_none()
    if c2 is None:
        c2 = Course(
            regulation_id=reg.id,
            code="CS102",
            title="Data Structures & Algorithms",
            credits=4,
            part=CoursePart.MAJOR_CORE,
            semester=2,
            tenant_id=tenant_id,
        )
        session.add(c2)
        await session.flush()

    # 5. COs for CS101
    co1 = (await session.execute(scoped(select(CO), CO, tenant_id).where(CO.course_id == c1.id, CO.code == "CO1"))).scalar_one_or_none()
    if co1 is None:
        co1 = CO(course_id=c1.id, code="CO1", statement="Understand Python syntax & control statements", tenant_id=tenant_id)
        session.add(co1)
        await session.flush()

    # 6. POs
    po1 = (await session.execute(scoped(select(PO), PO, tenant_id).where(PO.regulation_id == reg.id, PO.code == "PO1"))).scalar_one_or_none()
    if po1 is None:
        po1 = PO(regulation_id=reg.id, code="PO1", statement="Computational Knowledge & Logical Thinking", tenant_id=tenant_id)
        session.add(po1)
        await session.flush()

    # 7. Students
    s1 = (await session.execute(scoped(select(Student), Student, tenant_id).where(Student.roll_no == "24CS001"))).scalar_one_or_none()
    if s1 is None:
        s1 = Student(roll_no="24CS001", name="Aarav Sharma", batch=2024, tenant_id=tenant_id)
        session.add(s1)
        await session.flush()

    s2 = (await session.execute(scoped(select(Student), Student, tenant_id).where(Student.roll_no == "24CS002"))).scalar_one_or_none()
    if s2 is None:
        s2 = Student(roll_no="24CS002", name="Ananya Roy", batch=2024, tenant_id=tenant_id)
        session.add(s2)
        await session.flush()

    # 8. Enrollments
    e1 = (await session.execute(scoped(select(Enrollment), Enrollment, tenant_id).where(Enrollment.student_id == s1.id, Enrollment.course_id == c1.id))).scalar_one_or_none()
    if e1 is None:
        e1 = Enrollment(student_id=s1.id, course_id=c1.id, tenant_id=tenant_id)
        session.add(e1)

    e2 = (await session.execute(scoped(select(Enrollment), Enrollment, tenant_id).where(Enrollment.student_id == s2.id, Enrollment.course_id == c1.id))).scalar_one_or_none()
    if e2 is None:
        e2 = Enrollment(student_id=s2.id, course_id=c1.id, tenant_id=tenant_id)
        session.add(e2)

    # 9. Assessment & Questions
    asm = (await session.execute(scoped(select(Assessment), Assessment, tenant_id).where(Assessment.course_id == c1.id, Assessment.name == "CAT-1"))).scalar_one_or_none()
    if asm is None:
        asm = Assessment(course_id=c1.id, kind=AssessmentKind.CAT, name="CAT-1", term="2024-Odd", tenant_id=tenant_id)
        session.add(asm)
        await session.flush()

        q1 = Question(assessment_id=asm.id, co_id=co1.id, number="Q1a", max_marks=10.0, bloom=Bloom.APPLY, tenant_id=tenant_id)
        q2 = Question(assessment_id=asm.id, co_id=co1.id, number="Q1b", max_marks=20.0, bloom=Bloom.ANALYZE, tenant_id=tenant_id)
        session.add_all([q1, q2])
        await session.flush()

        m1 = Mark(question_id=q1.id, student_id=s1.id, marks=8.5, tenant_id=tenant_id)
        m2 = Mark(question_id=q2.id, student_id=s1.id, marks=14.0, tenant_id=tenant_id)
        m3 = Mark(question_id=q1.id, student_id=s2.id, marks=4.0, tenant_id=tenant_id)  # Low score (<40%) for AI Remediation test
        m4 = Mark(question_id=q2.id, student_id=s2.id, marks=6.0, tenant_id=tenant_id)
        session.add_all([m1, m2, m3, m4])

    await session.commit()

    return {
        "status": "seeded",
        "department": dept.name,
        "program": prog.name,
        "regulation": reg.code,
        "course": c1.code,
    }
