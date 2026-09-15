from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import CO, Course, Regulation
from app.schemas.courses import COIn, COOut, CourseIn, CourseOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["courses"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY)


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
    from app.services.workflow import ensure_curriculum_editable
    await ensure_curriculum_editable(session, tenant_id, "course", course_id)
    
    stmt = select(CO).where(CO.course_id == course_id, CO.code == body.code)
    existing = (await session.execute(stmt)).scalar_one_or_none()
    
    if existing:
        existing.statement = body.statement
        existing.bloom = body.bloom
        co = existing
    else:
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


from app.schemas.courses import COGenerateRequest, CORefineRequest, CODraft
from app.agent.co_generator import generate_cos, refine_cos

@router.post("/courses/{course_id}/co-generate", response_model=list[CODraft])
async def generate_co_drafts(course_id: int, body: COGenerateRequest,
                             tenant_id: int = Depends(get_tenant_id),
                             session: AsyncSession = Depends(get_session),
                             _: object = Depends(_staff)) -> list[CODraft]:
    course = await require_owned(session, Course, course_id, tenant_id)
    
    from app.models import PO
    stmt = scoped(select(PO), PO, tenant_id).where(PO.regulation_id == course.regulation_id)
    pos = list((await session.execute(stmt)).scalars().all())
    
    pos_text = ""
    if pos:
        pos_text = "Program Outcomes:\n" + "\n".join(f"- {po.code}: {po.statement}" for po in pos)
        
    return await generate_cos(body.syllabus, pos_text)


@router.post("/courses/{course_id}/co-refine", response_model=list[CODraft])
async def refine_co_drafts(course_id: int, body: CORefineRequest,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           _: object = Depends(_staff)) -> list[CODraft]:
    await require_owned(session, Course, course_id, tenant_id)
    return await refine_cos(body.statements)


from app.models.courses import CourseNote
from app.models.user import User
from app.schemas.courses import CourseNoteIn, CourseNoteOut

@router.get("/courses/{course_id}/notes", response_model=list[CourseNoteOut])
async def list_course_notes(
    course_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff)
) -> list[dict]:
    await require_owned(session, Course, course_id, tenant_id)
    stmt = (
        select(CourseNote, User.email)
        .join(User, CourseNote.author_id == User.id)
        .where(CourseNote.course_id == course_id, CourseNote.tenant_id == tenant_id)
        .order_by(CourseNote.created_at.desc())
    )
    res = (await session.execute(stmt)).all()
    
    out = []
    for note, email in res:
        out.append({
            "id": note.id,
            "course_id": note.course_id,
            "term": note.term,
            "author_id": note.author_id,
            "author_email": email,
            "note_type": note.note_type,
            "content": note.content
        })
    return out

@router.post("/courses/{course_id}/notes", response_model=CourseNoteOut, status_code=status.HTTP_201_CREATED)
async def create_course_note(
    course_id: int,
    body: CourseNoteIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(_staff)
) -> dict:
    await require_owned(session, Course, course_id, tenant_id)
    
    stmt = select(CourseNote).where(
        CourseNote.course_id == course_id,
        CourseNote.term == body.term,
        CourseNote.author_id == user.id,
        CourseNote.tenant_id == tenant_id
    )
    existing = (await session.execute(stmt)).scalar_one_or_none()
    
    if existing:
        existing.note_type = body.note_type
        existing.content = body.content
        note = existing
    else:
        note = CourseNote(
            course_id=course_id,
            term=body.term,
            author_id=user.id,
            note_type=body.note_type,
            content=body.content,
            tenant_id=tenant_id
        )
        session.add(note)
        
    await session.commit()
    await session.refresh(note)
    
    return {
        "id": note.id,
        "course_id": note.course_id,
        "term": note.term,
        "author_id": note.author_id,
        "author_email": user.email,
        "note_type": note.note_type,
        "content": note.content
    }
