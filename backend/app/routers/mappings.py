from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import CO, COPOMap, COPSOMap, Course, PO, PSO, Program, Regulation
from app.schemas.mappings import COPOMapIn, COPOMapOut, COPSOMapIn, COPSOMapOut
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["mappings"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY)


async def _validate_co(session, course_id, co_id, tenant_id) -> Course:
    course = await require_owned(session, Course, course_id, tenant_id)
    co = await require_owned(session, CO, co_id, tenant_id)
    if co.course_id != course_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "CO not in this course")
    from app.services.workflow import ensure_curriculum_editable
    await ensure_curriculum_editable(session, tenant_id, "course", course_id)
    return course


async def _upsert(session, map_model, filters: dict, weight: int, tenant_id: int):
    stmt = scoped(select(map_model), map_model, tenant_id)
    for col, val in filters.items():
        stmt = stmt.where(getattr(map_model, col) == val)
    existing = (await session.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        existing.weight = weight
        await session.commit()
        await session.refresh(existing)
        return existing, False
    row = map_model(tenant_id=tenant_id, weight=weight, **filters)
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row, True


async def _delete_cell(session, map_model, course_id, co_id, other_col, other_id, tenant_id):
    """Delete one matrix cell, verifying the mapping's CO belongs to this course."""
    await require_owned(session, Course, course_id, tenant_id)
    row = (await session.execute(
        scoped(select(map_model), map_model, tenant_id)
        .join(CO, CO.id == map_model.co_id)
        .where(CO.course_id == course_id,
               map_model.co_id == co_id,
               getattr(map_model, other_col) == other_id)
    )).scalar_one_or_none()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mapping not found")
    await session.delete(row)
    await session.commit()


@router.post("/courses/{course_id}/co-po-map", response_model=COPOMapOut)
async def upsert_co_po(course_id: int, body: COPOMapIn, response: Response,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> COPOMap:
    course = await _validate_co(session, course_id, body.co_id, tenant_id)
    po = await require_owned(session, PO, body.po_id, tenant_id)
    if po.regulation_id != course.regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PO not in course's regulation")
    row, created = await _upsert(session, COPOMap,
                                 {"co_id": body.co_id, "po_id": body.po_id},
                                 body.weight, tenant_id)
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return row


@router.get("/courses/{course_id}/co-po-map", response_model=list[COPOMapOut])
async def list_co_po(course_id: int,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> list[COPOMap]:
    await require_owned(session, Course, course_id, tenant_id)
    stmt = (scoped(select(COPOMap), COPOMap, tenant_id)
            .join(CO, CO.id == COPOMap.co_id)
            .where(CO.course_id == course_id).order_by(COPOMap.id))
    return list((await session.execute(stmt)).scalars().all())


@router.delete("/courses/{course_id}/co-po-map/{co_id}/{po_id}",
               status_code=status.HTTP_204_NO_CONTENT)
async def delete_co_po(course_id: int, co_id: int, po_id: int,
                       tenant_id: int = Depends(get_tenant_id),
                       session: AsyncSession = Depends(get_session),
                       _: object = Depends(_staff)) -> Response:
    await _delete_cell(session, COPOMap, course_id, co_id, "po_id", po_id, tenant_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/courses/{course_id}/co-pso-map", response_model=COPSOMapOut)
async def upsert_co_pso(course_id: int, body: COPSOMapIn, response: Response,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> COPSOMap:
    course = await _validate_co(session, course_id, body.co_id, tenant_id)
    pso = await require_owned(session, PSO, body.pso_id, tenant_id)
    if pso.regulation_id != course.regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PSO not in course's regulation")
    row, created = await _upsert(session, COPSOMap,
                                 {"co_id": body.co_id, "pso_id": body.pso_id},
                                 body.weight, tenant_id)
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return row


@router.get("/courses/{course_id}/co-pso-map", response_model=list[COPSOMapOut])
async def list_co_pso(course_id: int,
                      tenant_id: int = Depends(get_tenant_id),
                      session: AsyncSession = Depends(get_session),
                      _: object = Depends(_staff)) -> list[COPSOMap]:
    await require_owned(session, Course, course_id, tenant_id)
    stmt = (scoped(select(COPSOMap), COPSOMap, tenant_id)
            .join(CO, CO.id == COPSOMap.co_id)
            .where(CO.course_id == course_id).order_by(COPSOMap.id))
    return list((await session.execute(stmt)).scalars().all())


@router.delete("/courses/{course_id}/co-pso-map/{co_id}/{pso_id}",
               status_code=status.HTTP_204_NO_CONTENT)
async def delete_co_pso(course_id: int, co_id: int, pso_id: int,
                        tenant_id: int = Depends(get_tenant_id),
                        session: AsyncSession = Depends(get_session),
                        _: object = Depends(_staff)) -> Response:
    await _delete_cell(session, COPSOMap, course_id, co_id, "pso_id", pso_id, tenant_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


from app.agent.mapping_suggester import suggest_mappings
from app.schemas.mappings import MappingSuggestionResponse

@router.post("/courses/{course_id}/suggest-mappings", response_model=MappingSuggestionResponse)
async def suggest_mappings_endpoint(course_id: int,
                                    tenant_id: int = Depends(get_tenant_id),
                                    session: AsyncSession = Depends(get_session),
                                    _: object = Depends(_staff)) -> MappingSuggestionResponse:
    course = await require_owned(session, Course, course_id, tenant_id)
    
    cos = list((await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == course_id).order_by(CO.id)
    )).scalars().all())
    
    pos = list((await session.execute(
        scoped(select(PO), PO, tenant_id).where(PO.regulation_id == course.regulation_id).order_by(PO.id)
    )).scalars().all())
    
    psos = list((await session.execute(
        scoped(select(PSO), PSO, tenant_id).where(PSO.regulation_id == course.regulation_id).order_by(PSO.id)
    )).scalars().all())
    
    if not cos:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Course must have Course Outcomes (COs) defined before suggesting mappings. Click 'Generate COs' or 'Load Bloom COs' first."
        )
    if not pos and not psos:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "This regulation does not have Program Outcomes (POs) or PSOs configured yet. Please configure POs in Regulation Outcomes first."
        )
        
    co_dicts = [{"id": co.id, "code": co.code, "statement": co.statement} for co in cos]
    po_dicts = [{"id": po.id, "code": po.code, "statement": po.statement} for po in pos]
    pso_dicts = [{"id": pso.id, "code": pso.code, "statement": pso.statement} for pso in psos]
    
    return await suggest_mappings(co_dicts, po_dicts, pso_dicts)


@router.post("/courses/{course_id}/auto-map")
async def auto_map_course_endpoint(course_id: int,
                                   tenant_id: int = Depends(get_tenant_id),
                                   session: AsyncSession = Depends(get_session),
                                   _: object = Depends(_staff)) -> dict:
    course = await require_owned(session, Course, course_id, tenant_id)
    reg = await require_owned(session, Regulation, course.regulation_id, tenant_id)
    from app.models import Program
    prog = await require_owned(session, Program, reg.program_id, tenant_id)
    is_pg = (prog.level or "UG").upper() == "PG"

    cos = list((await session.execute(
        scoped(select(CO), CO, tenant_id).where(CO.course_id == course_id).order_by(CO.id)
    )).scalars().all())

    pos = list((await session.execute(
        scoped(select(PO), PO, tenant_id).where(PO.regulation_id == course.regulation_id).order_by(PO.id)
    )).scalars().all())

    psos = list((await session.execute(
        scoped(select(PSO), PSO, tenant_id).where(PSO.regulation_id == course.regulation_id).order_by(PSO.id)
    )).scalars().all())

    if not cos:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Course must have Course Outcomes (COs) defined before auto-aligning. Click 'Load Bloom COs' or 'Generate COs' first."
        )
    if not pos and not psos:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "This regulation does not have Program Outcomes (POs) or PSOs configured yet. Please configure POs in Regulation Outcomes first."
        )

    po_map = {p.code.upper(): p.id for p in pos}
    pso_map = {p.code.upper(): p.id for p in psos}

    ug_bloom_blueprint = {
        "K1": {"pos": {"PO1": 2, "PO2": 1}, "psos": {}},
        "K2": {"pos": {"PO1": 2, "PO2": 2}, "psos": {"PSO1": 1}},
        "K3": {"pos": {"PO1": 3, "PO2": 2, "PO3": 2}, "psos": {"PSO1": 2}},
        "K4": {"pos": {"PO2": 3, "PO4": 2, "PO5": 2}, "psos": {"PSO2": 2}},
        "K5": {"pos": {"PO2": 3, "PO3": 3, "PO5": 2}, "psos": {"PSO1": 2, "PSO2": 2}},
        "K6": {"pos": {"PO3": 3, "PO5": 3, "PO11": 2}, "psos": {"PSO1": 3, "PSO2": 2}},
    }

    pg_bloom_blueprint = {
        "K1": {"pos": {"PO1": 3, "PO2": 2}, "psos": {}},
        "K2": {"pos": {"PO1": 3, "PO2": 2}, "psos": {"PSO1": 2}},
        "K3": {"pos": {"PO1": 3, "PO2": 3, "PO3": 2}, "psos": {"PSO1": 2}},
        "K4": {"pos": {"PO2": 3, "PO4": 3}, "psos": {"PSO2": 3}},
        "K5": {"pos": {"PO2": 3, "PO4": 3, "PO5": 2}, "psos": {"PSO1": 2, "PSO2": 2}},
        "K6": {"pos": {"PO4": 3, "PO5": 3, "PO6": 3}, "psos": {"PSO1": 3, "PSO2": 3}},
    }

    blueprint = pg_bloom_blueprint if is_pg else ug_bloom_blueprint
    mapped_count = 0

    for co in cos:
        bloom_key = co.bloom.value.upper() if hasattr(co.bloom, "value") else str(co.bloom).upper()
        rules = blueprint.get(bloom_key, blueprint.get("K3"))

        for po_code, weight in rules.get("pos", {}).items():
            po_id = po_map.get(po_code)
            if po_id:
                await _upsert(session, COPOMap, {"co_id": co.id, "po_id": po_id}, weight, tenant_id)
                mapped_count += 1

        for pso_code, weight in rules.get("psos", {}).items():
            pso_id = pso_map.get(pso_code)
            if pso_id:
                await _upsert(session, COPSOMap, {"co_id": co.id, "pso_id": pso_id}, weight, tenant_id)
                mapped_count += 1

    await session.commit()
    return {"message": "Auto-mapping complete", "mapped_count": mapped_count}

