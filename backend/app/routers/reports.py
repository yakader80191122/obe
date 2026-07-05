import io
from datetime import date

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import Regulation
from app.reports import build_attainment_workbook
from app.services.reports import gather_report_data
from app.tenancy import get_tenant_id, require_owned, require_roles

router = APIRouter(tags=["reports"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)

_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("/regulations/{regulation_id}/reports/attainment.xlsx")
async def download_attainment_report(
    regulation_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> StreamingResponse:
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    data = await gather_report_data(session, tenant_id, regulation_id, date.today().isoformat())
    content = build_attainment_workbook(data)
    filename = f"attainment-{reg.code}.xlsx"
    return StreamingResponse(
        io.BytesIO(content), media_type=_XLSX,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
