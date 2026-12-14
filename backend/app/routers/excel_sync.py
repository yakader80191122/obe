import io
import zipfile
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from openpyxl.utils.exceptions import InvalidFileException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import CoursePart, Role
from app.models import Assessment, CO, COPOMap, Course, Department, Enrollment, PO, Program, Regulation, Student, User
from app.models.org import infer_program_duration
from app.tenancy import get_tenant_id, require_roles, scoped
from app.imports.excel_sync import (
    build_students_template, parse_students_excel,
    build_courses_template, parse_courses_excel,
    build_copo_matrix_template, parse_copo_matrix_excel
)

router = APIRouter(prefix="/sync/excel", tags=["excel_sync"])
_staff = require_roles(
    Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY, perm="obe.academics.manage"
)
_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

@router.get("/options/courses")
async def list_excel_course_options(
    semester: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff)
):
    stmt = scoped(select(Course), Course, tenant_id)
    if semester is not None:
        stmt = stmt.where(Course.semester == semester)
    courses = (await session.execute(stmt.order_by(Course.semester, Course.code))).scalars().all()
    regs = {
        r.id: r
        for r in (await session.execute(scoped(select(Regulation), Regulation, tenant_id))).scalars().all()
    }
    progs = {
        p.id: p
        for p in (await session.execute(scoped(select(Program), Program, tenant_id))).scalars().all()
    }
    depts = {
        d.id: d
        for d in (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().all()
    }
    out = []
    for c in courses:
        reg = regs.get(c.regulation_id)
        prog = progs.get(reg.program_id) if reg else None
        dept = depts.get(prog.department_id) if prog else None
        sem = c.semester or 1
        yr = (sem + 1) // 2 if sem > 0 else 1
        inferred_dur = infer_program_duration(prog.level if prog else None, prog.degree if prog else None)
        prog_duration = max(yr, (prog.duration_years if prog and prog.duration_years else inferred_dur))
        out.append({
            "id": c.id,
            "code": c.code,
            "title": c.title,
            "semester": c.semester,
            "year_of_study": yr,
            "credits": c.credits,
            "regulation_id": reg.id if reg else None,
            "regulation_code": reg.code if reg else None,
            "regulation_year": reg.year if reg else None,
            "program_id": prog.id if prog else None,
            "program_name": prog.name if prog else None,
            "program_level": prog.level if prog else None,
            "program_degree": prog.degree if prog else None,
            "program_duration_years": prog_duration,
            "department_name": dept.name if dept else None,
        })
    return out

@router.get("/options/assessments")
async def list_excel_assessment_options(
    semester: int | None = Query(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff)
):
    stmt = (
        scoped(select(Assessment), Assessment, tenant_id)
        .join(Course, Course.id == Assessment.course_id)
    )
    if semester is not None:
        stmt = stmt.where(Course.semester == semester)
    stmt = stmt.order_by(Assessment.id.desc())
    assessments = (await session.execute(stmt)).scalars().all()
    out = []
    for asm in assessments:
        course = (await session.execute(
            scoped(select(Course), Course, tenant_id).where(Course.id == asm.course_id)
        )).scalar_one_or_none()
        out.append({
            "id": asm.id,
            "name": asm.name,
            "term": asm.term,
            "course_code": course.code if course else f"Course #{asm.course_id}",
            "course_title": course.title if course else "",
            "semester": course.semester if course else None
        })
    return out

# 1. STUDENTS SYNC
@router.get("/templates/students")
async def download_students_template(user: User = Depends(_staff)) -> Response:
    content = build_students_template()
    return Response(content=content, media_type=_XLSX, headers={
        "Content-Disposition": 'attachment; filename="students-roster-template.xlsx"'
    })

@router.post("/students/import")
async def import_students(
    file: UploadFile = File(...),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff)
):
    try:
        data = await file.read()
        rows, errors = parse_students_excel(data)
    except (zipfile.BadZipFile, InvalidFileException):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid .xlsx file format")

    reg = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id)
    )).scalars().first()
    
    if not reg:
        dept = (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().first()
        if not dept:
            dept = Department(name="Computer Science & Engineering", code="CSE", tenant_id=tenant_id)
            session.add(dept)
            await session.flush()

        prog = (await session.execute(scoped(select(Program), Program, tenant_id))).scalars().first()
        if not prog:
            prog = Program(department_id=dept.id, name="B.Tech Computer Science", tenant_id=tenant_id)
            session.add(prog)
            await session.flush()

        reg = Regulation(program_id=prog.id, code="R2026", year=2026, tenant_id=tenant_id)
        session.add(reg)
        await session.flush()

    created, updated = 0, 0
    for item in rows:
        existing = (await session.execute(
            scoped(select(Student), Student, tenant_id)
            .where(Student.roll_no == item["roll_no"])
        )).scalar_one_or_none()

        if existing:
            existing.name = item["name"]
            existing.email = item["email"]
            updated += 1
        else:
            new_student = Student(
                regulation_id=reg.id,
                roll_no=item["roll_no"],
                name=item["name"],
                email=item["email"],
                tenant_id=tenant_id
            )
            session.add(new_student)
            created += 1

    await session.commit()
    return {
        "success": True,
        "created": created,
        "updated": updated,
        "total_processed": len(rows),
        "errors": errors
    }

# 2. COURSES SYNC
@router.get("/templates/courses")
async def download_courses_template(user: User = Depends(_staff)) -> Response:
    content = build_courses_template()
    return Response(content=content, media_type=_XLSX, headers={
        "Content-Disposition": 'attachment; filename="courses-catalog-template.xlsx"'
    })

@router.post("/courses/import")
async def import_courses(
    file: UploadFile = File(...),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff)
):
    try:
        data = await file.read()
        rows, errors = parse_courses_excel(data)
    except (zipfile.BadZipFile, InvalidFileException):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid .xlsx file format")

    reg = (await session.execute(
        scoped(select(Regulation), Regulation, tenant_id)
    )).scalars().first()
    
    if not reg:
        dept = (await session.execute(scoped(select(Department), Department, tenant_id))).scalars().first()
        if not dept:
            dept = Department(name="Computer Science & Engineering", code="CSE", tenant_id=tenant_id)
            session.add(dept)
            await session.flush()

        prog = (await session.execute(scoped(select(Program), Program, tenant_id))).scalars().first()
        if not prog:
            prog = Program(department_id=dept.id, name="B.Tech Computer Science", tenant_id=tenant_id)
            session.add(prog)
            await session.flush()

        reg = Regulation(program_id=prog.id, code="R2026", year=2026, tenant_id=tenant_id)
        session.add(reg)
        await session.flush()

    created, updated = 0, 0
    for item in rows:
        existing = (await session.execute(
            scoped(select(Course), Course, tenant_id)
            .where(Course.regulation_id == reg.id, Course.code == item["code"], Course.semester == 1)
        )).scalar_one_or_none()

        if existing:
            existing.title = item["title"]
            existing.credits = int(item["credits"])
            updated += 1
        else:
            new_course = Course(
                regulation_id=reg.id,
                code=item["code"],
                title=item["title"],
                credits=int(item["credits"]),
                part=CoursePart.CORE,
                semester=1,
                tenant_id=tenant_id
            )
            session.add(new_course)
            created += 1

    await session.commit()
    return {
        "success": True,
        "created": created,
        "updated": updated,
        "total_processed": len(rows),
        "errors": errors
    }

# 3. CO-PO MATRIX SYNC
@router.get("/templates/copo-matrix/{course_id}")
async def download_copo_template(
    course_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff)
) -> Response:
    course = (await session.execute(
        scoped(select(Course), Course, tenant_id).where(Course.id == course_id)
    )).scalar_one_or_none()
    if not course:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Course not found")

    cos_db = (await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == course_id)
    )).scalars().all()
    pos_db = (await session.execute(
        scoped(select(PO), PO, tenant_id).where(PO.regulation_id == course.regulation_id)
    )).scalars().all()

    cos = [co.code for co in cos_db] if cos_db else ["CO1", "CO2", "CO3", "CO4", "CO5"]
    pos = [po.code for po in pos_db] if pos_db else [f"PO{i}" for i in range(1, 13)]

    content = build_copo_matrix_template(course.code, cos, pos)
    return Response(content=content, media_type=_XLSX, headers={
        "Content-Disposition": f'attachment; filename="copo-matrix-{course.code}.xlsx"'
    })
