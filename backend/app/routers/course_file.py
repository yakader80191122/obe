import io
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Course
from app.reports.course_file_zip import build_course_file_zip
from app.services.course_file import gather_course_file_data, get_course_file_summary
from app.tenancy import get_tenant_id, require_course_access, require_owned, require_roles

router = APIRouter(tags=["course-file"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY, Role.BOS)

_ZIP_TYPE = "application/zip"


@router.get("/courses/{course_id}/course-file/summary")
async def course_file_summary(
    course_id: int,
    term: str | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user=Depends(_staff),
) -> dict:
    course = await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course.id, user, tenant_id)
    return await get_course_file_summary(session, tenant_id, course_id, term)


@router.get("/courses/{course_id}/course-file/package.zip")
async def download_course_file_package(
    course_id: int,
    term: str | None = Query(default=None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    user=Depends(_staff),
) -> StreamingResponse:
    course = await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course.id, user, tenant_id)

    bundle = await gather_course_file_data(session, tenant_id, course_id, term)
    zip_bytes = build_course_file_zip(bundle)

    term_label = term or bundle.term
    filename = f"CourseFile_{course.code}_{term_label}.zip"

    return StreamingResponse(
        io.BytesIO(zip_bytes),
        media_type=_ZIP_TYPE,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
