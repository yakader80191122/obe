import zipfile

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from openpyxl.utils.exceptions import InvalidFileException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.imports.excel import build_template, parse_marks
from app.models import Assessment, Enrollment, Mark, Question, Student
from app.schemas.marks import (
    MarkCell, MarkGridOut, MarksBulkIn, MarksBulkResult, MarksImportResult, QuestionCell,
    StudentCell,
)
from app.tenancy import get_tenant_id, require_course_access, require_owned, require_roles, scoped
from app.models import User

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


async def _upsert_mark(session, question_id: int, student_id: int, marks: float, tenant_id: int) -> None:
    existing = (await session.execute(
        scoped(select(Mark), Mark, tenant_id)
        .where(Mark.question_id == question_id, Mark.student_id == student_id)
    )).scalar_one_or_none()
    if existing is not None:
        existing.marks = marks
    else:
        session.add(Mark(question_id=question_id, student_id=student_id,
                         marks=marks, tenant_id=tenant_id))


@router.post("/assessments/{assessment_id}/marks", response_model=MarksBulkResult)
async def upsert_marks(assessment_id: int, body: MarksBulkIn,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       user: User = Depends(_staff)) -> MarksBulkResult:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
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
        await _upsert_mark(session, item.question_id, item.student_id, item.marks, tenant_id)
        count += 1
    await session.commit()
    return MarksBulkResult(upserted=count)


@router.get("/assessments/{assessment_id}/marks", response_model=MarkGridOut)
async def marks_grid(assessment_id: int,
                      tenant_id: int = Depends(get_tenant_id),
                      session: AsyncSession = Depends(get_session),
                      user: User = Depends(_staff)) -> MarkGridOut:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    questions = list((await _questions_of(session, assessment_id, tenant_id)).values())
    questions.sort(key=lambda q: q.id)
    students = await _enrolled_students(session, assessment.course_id, assessment.term, tenant_id)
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


_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


async def _enrolled_students(session, course_id, term, tenant_id) -> list[Student]:
    return list((await session.execute(
        scoped(select(Student), Student, tenant_id)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .where(Enrollment.course_id == course_id, Enrollment.term == term)
        .distinct()
        .order_by(Student.roll_no)
    )).scalars().all())


@router.get("/assessments/{assessment_id}/marks/template")
async def marks_template(assessment_id: int,
                          tenant_id: int = Depends(get_tenant_id),
                          session: AsyncSession = Depends(get_session),
                          user: User = Depends(_staff)) -> Response:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    questions = sorted((await _questions_of(session, assessment_id, tenant_id)).values(),
                       key=lambda q: q.id)
    students = await _enrolled_students(session, assessment.course_id, assessment.term, tenant_id)
    data = build_template(
        assessment.name,
        [(q.id, q.number, q.max_marks) for q in questions],
        [(s.id, s.roll_no, s.name) for s in students],
    )
    return Response(content=data, media_type=_XLSX, headers={
        "Content-Disposition": f'attachment; filename="assessment-{assessment_id}-marks.xlsx"'
    })


@router.post("/assessments/{assessment_id}/marks/import", response_model=MarksImportResult)
async def import_marks(assessment_id: int, file: UploadFile = File(...),
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        user: User = Depends(_staff)) -> MarksImportResult:
    assessment = await require_owned(session, Assessment, assessment_id, tenant_id)
    await require_course_access(session, assessment.course_id, user, tenant_id)
    questions = await _questions_of(session, assessment_id, tenant_id)
    enrolled = await _enrolled_ids(session, assessment.course_id, tenant_id)
    by_number = {q.number: q.id for q in questions.values()}
    try:
        rows, errors = parse_marks(await file.read(), by_number, enrolled)
    except (zipfile.BadZipFile, InvalidFileException):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                            "Could not read the uploaded file; expected a .xlsx spreadsheet")
    count = 0
    for qid, sid, marks in rows:
        q = questions.get(qid)
        if q is None or marks > q.max_marks:
            errors.append(f"Student {sid}, question {qid}: marks {marks} invalid (max {q.max_marks if q else '?'})")
            continue
        await _upsert_mark(session, qid, sid, marks, tenant_id)
        count += 1
    await session.commit()
    return MarksImportResult(upserted=count, errors=errors)

