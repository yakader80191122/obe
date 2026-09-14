from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import PEO, PO, PSO, POPEOMap, Regulation
from app.schemas.outcomes import (
    PEOIn, PEOOut, POIn, POOut, POPEOMapIn, POPEOMapOut, PSOIn, PSOOut,
)
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["outcomes"])
_staff = require_roles(Role.IQAC, Role.HOD)
_read_roles = require_roles(Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY)



async def _create(session, model, regulation_id, tenant_id, code, statement):
    await require_owned(session, Regulation, regulation_id, tenant_id)
    row = model(regulation_id=regulation_id, code=code, statement=statement,
                tenant_id=tenant_id)
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row


async def _list(session, model, regulation_id, tenant_id):
    stmt = scoped(select(model), model, tenant_id).where(
        model.regulation_id == regulation_id
    ).order_by(model.id)
    return list((await session.execute(stmt)).scalars().all())


@router.post("/regulations/{regulation_id}/peos", response_model=PEOOut,
             status_code=status.HTTP_201_CREATED)
async def create_peo(regulation_id: int, body: PEOIn,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> PEO:
    return await _create(session, PEO, regulation_id, tenant_id, body.code, body.statement)


@router.get("/regulations/{regulation_id}/peos", response_model=list[PEOOut])
async def list_peos(regulation_id: int,
                    tenant_id: int = Depends(get_tenant_id),
                    session: AsyncSession = Depends(get_session),
                    _: object = Depends(_read_roles)) -> list[PEO]:
    return await _list(session, PEO, regulation_id, tenant_id)


@router.post("/regulations/{regulation_id}/pos", response_model=POOut,
             status_code=status.HTTP_201_CREATED)
async def create_po(regulation_id: int, body: POIn,
                    tenant_id: int = Depends(get_tenant_id),
                    session: AsyncSession = Depends(get_session),
                    _: object = Depends(_staff)) -> PO:
    return await _create(session, PO, regulation_id, tenant_id, body.code, body.statement)


@router.get("/regulations/{regulation_id}/pos", response_model=list[POOut])
async def list_pos(regulation_id: int,
                   tenant_id: int = Depends(get_tenant_id),
                   session: AsyncSession = Depends(get_session),
                   _: object = Depends(_read_roles)) -> list[PO]:
    return await _list(session, PO, regulation_id, tenant_id)


@router.post("/regulations/{regulation_id}/psos", response_model=PSOOut,
             status_code=status.HTTP_201_CREATED)
async def create_pso(regulation_id: int, body: PSOIn,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> PSO:
    return await _create(session, PSO, regulation_id, tenant_id, body.code, body.statement)


@router.get("/regulations/{regulation_id}/psos", response_model=list[PSOOut])
async def list_psos(regulation_id: int,
                    tenant_id: int = Depends(get_tenant_id),
                    session: AsyncSession = Depends(get_session),
                    _: object = Depends(_read_roles)) -> list[PSO]:
    return await _list(session, PSO, regulation_id, tenant_id)


@router.post("/regulations/{regulation_id}/po-peo-map", response_model=POPEOMapOut,
             status_code=status.HTTP_201_CREATED)
async def map_po_peo(regulation_id: int, body: POPEOMapIn,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> POPEOMap:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    po = await require_owned(session, PO, body.po_id, tenant_id)
    peo = await require_owned(session, PEO, body.peo_id, tenant_id)
    if po.regulation_id != regulation_id or peo.regulation_id != regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PO/PEO not in this regulation")
    exists = (await session.execute(
        scoped(select(POPEOMap), POPEOMap, tenant_id)
        .where(POPEOMap.po_id == body.po_id, POPEOMap.peo_id == body.peo_id)
    )).scalar_one_or_none()
    if exists is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Mapping already exists")
    row = POPEOMap(po_id=body.po_id, peo_id=body.peo_id, tenant_id=tenant_id)
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row


@router.get("/regulations/{regulation_id}/po-peo-map", response_model=list[POPEOMapOut])
async def list_po_peo_map(regulation_id: int,
                          tenant_id: int = Depends(get_tenant_id),
                          session: AsyncSession = Depends(get_session),
                          _: object = Depends(_read_roles)) -> list[POPEOMap]:
    stmt = (scoped(select(POPEOMap), POPEOMap, tenant_id)
            .join(PO, PO.id == POPEOMap.po_id)
            .where(PO.regulation_id == regulation_id)
            .order_by(POPEOMap.id))
    return list((await session.execute(stmt)).scalars().all())


@router.delete("/regulations/{regulation_id}/peos/{peo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_peo(regulation_id: int, peo_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)):
    await require_owned(session, Regulation, regulation_id, tenant_id)
    peo = await require_owned(session, PEO, peo_id, tenant_id)
    if peo.regulation_id != regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PEO not in this regulation")
    await session.delete(peo)
    await session.commit()


@router.delete("/regulations/{regulation_id}/pos/{po_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_po(regulation_id: int, po_id: int,
                    tenant_id: int = Depends(get_tenant_id),
                    session: AsyncSession = Depends(get_session),
                    _: object = Depends(_staff)):
    await require_owned(session, Regulation, regulation_id, tenant_id)
    po = await require_owned(session, PO, po_id, tenant_id)
    if po.regulation_id != regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PO not in this regulation")
    await session.delete(po)
    await session.commit()


@router.delete("/regulations/{regulation_id}/psos/{pso_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_pso(regulation_id: int, pso_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)):
    await require_owned(session, Regulation, regulation_id, tenant_id)
    pso = await require_owned(session, PSO, pso_id, tenant_id)
    if pso.regulation_id != regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PSO not in this regulation")
    await session.delete(pso)
    await session.commit()
from app.agent.llm import get_llm_client
from app.models import Course, CO, Program
from app.schemas.outcomes import GapAnalysisRequest, GapAnalysisResponse
import json

@router.post("/regulations/{regulation_id}/gap-analysis", response_model=GapAnalysisResponse)
async def analyze_gap(regulation_id: int, body: GapAnalysisRequest,
                      tenant_id: int = Depends(get_tenant_id),
                      session: AsyncSession = Depends(get_session),
                      _: object = Depends(_staff)):
    regulation = await require_owned(session, Regulation, regulation_id, tenant_id)
    program = await require_owned(session, Program, regulation.program_id, tenant_id)
    program_name = program.name

    pos = await _list(session, PO, regulation_id, tenant_id)
    po_text = "\n".join(f"{po.code}: {po.statement}" for po in pos)

    stmt = scoped(select(Course), Course, tenant_id).where(Course.regulation_id == regulation_id)
    courses = (await session.execute(stmt)).scalars().all()
    course_texts = []
    for c in courses:
        co_stmt = scoped(select(CO), CO, tenant_id).where(CO.course_id == c.id)
        cos = (await session.execute(co_stmt)).scalars().all()
        cos_text = "\n".join(f"  {co.code}: {co.statement}" for co in cos)
        course_texts.append(f"{c.code} - {c.title}:\n{cos_text}")

    all_courses = "\n\n".join(course_texts)

    system = "You are an expert curriculum designer and industry analyst."
    user = f"""Analyze the curriculum gap for the '{program_name}' program.

Current Program Outcomes (POs):
{po_text}

Current Courses and Outcomes (COs):
{all_courses}

Provide a short, highly structured markdown report focusing strictly on:
1. **Industry Expectations**: A brief summary of what the industry currently expects.
2. **Identified Gaps (What we lack)**: A markdown table detailing missing skills, tools, or topics.
3. **Recommendations (Where to improve)**: Actionable steps to improve the curriculum.

Use proper markdown headings (###) and format the gaps as a table. Keep it very concise and straight to the point.
Return the response as a JSON object with a single key "analysis" containing your markdown formatted report."""

    llm = get_llm_client()
    try:
        content, _ = await llm.complete_json_raw(system, user)
        data = json.loads(content)
        analysis = data.get("analysis", "Error in generating analysis.")
    except Exception as e:
        analysis = f"Analysis failed: {str(e)}"

    return {"analysis": analysis}




