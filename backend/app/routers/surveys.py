from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_session
from app.engine.attainment import AttainmentParams, blend_direct_indirect, compute_indirect_level, po_rollup
from app.enums import Role, SurveyStatus
from app.models import CO, COPOMap, PO, AttainmentConfig, Course, Enrollment, Question, Regulation, Student, Survey, SurveyAnswer, SurveyQuestion, SurveyResponse
from app.schemas.survey import (
    IndirectCOAttainmentOut,
    IndirectPOAttainmentOut,
    SurveyCreate,
    SurveyDispatchOut,
    SurveyOut,
    SurveyResponseCreate,
    SurveyResponseOut,
    SurveyUpdate,
)

from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["surveys"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)


@router.post("/surveys", response_model=SurveyOut, status_code=status.HTTP_201_CREATED)
async def create_survey(
    body: SurveyCreate,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> Survey:
    if body.course_id:
        await require_owned(session, Course, body.course_id, tenant_id)
    if body.regulation_id:
        await require_owned(session, Regulation, body.regulation_id, tenant_id)

    survey = Survey(
        tenant_id=tenant_id,
        title=body.title,
        description=body.description,
        kind=body.kind,
        status=SurveyStatus.DRAFT,
        course_id=body.course_id,
        program_id=body.program_id,
        regulation_id=body.regulation_id,
    )
    session.add(survey)
    await session.flush()

    for q_data in body.questions:
        question = SurveyQuestion(
            survey_id=survey.id,
            prompt=q_data.prompt,
            co_id=q_data.co_id,
            po_id=q_data.po_id,
            pso_id=q_data.pso_id,
            order=q_data.order,
        )
        session.add(question)

    await session.commit()
    
    # Reload with questions
    stmt = (
        scoped(select(Survey), Survey, tenant_id)
        .options(selectinload(Survey.questions))
        .where(Survey.id == survey.id)
    )
    result = await session.execute(stmt)
    return result.scalar_one()


@router.get("/surveys", response_model=list[SurveyOut])
async def list_surveys(
    course_id: int | None = None,
    regulation_id: int | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[dict]:
    stmt = scoped(select(Survey), Survey, tenant_id).options(selectinload(Survey.questions))
    if course_id:
        stmt = stmt.where(Survey.course_id == course_id)
    if regulation_id:
        stmt = stmt.where(Survey.regulation_id == regulation_id)
    stmt = stmt.order_by(Survey.id.desc())

    surveys = (await session.execute(stmt)).scalars().all()

    out = []
    for s in surveys:
        cnt_stmt = select(func.count(SurveyResponse.id)).where(SurveyResponse.survey_id == s.id)
        res_cnt = (await session.execute(cnt_stmt)).scalar() or 0
        
        s_dict = SurveyOut.model_validate(s).model_dump()
        s_dict["response_count"] = res_cnt
        out.append(s_dict)
    return out


@router.get("/surveys/{survey_id}", response_model=SurveyOut)
async def get_survey(
    survey_id: int,
    session: AsyncSession = Depends(get_session),
) -> dict:
    stmt = (
        select(Survey)
        .options(selectinload(Survey.questions))
        .where(Survey.id == survey_id)
    )
    survey = (await session.execute(stmt)).scalar_one_or_none()
    if not survey:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Survey {survey_id} not found")

    cnt_stmt = select(func.count(SurveyResponse.id)).where(SurveyResponse.survey_id == survey.id)
    res_cnt = (await session.execute(cnt_stmt)).scalar() or 0

    s_dict = SurveyOut.model_validate(survey).model_dump()
    s_dict["response_count"] = res_cnt
    return s_dict


@router.patch("/surveys/{survey_id}", response_model=SurveyOut)
async def patch_survey(
    survey_id: int,
    body: SurveyUpdate,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> dict:
    survey = await require_owned(session, Survey, survey_id, tenant_id)
    if body.title is not None:
        survey.title = body.title
    if body.description is not None:
        survey.description = body.description
    if body.status is not None:
        survey.status = body.status

    await session.commit()
    return await get_survey(survey_id, session)


@router.delete("/surveys/{survey_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_survey(
    survey_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> None:
    survey = await require_owned(session, Survey, survey_id, tenant_id)
    await session.delete(survey)
    await session.commit()



@router.post("/surveys/{survey_id}/responses", status_code=status.HTTP_201_CREATED)
async def submit_survey_response(
    survey_id: int,
    body: SurveyResponseCreate,
    session: AsyncSession = Depends(get_session),
) -> dict:
    stmt = select(Survey).options(selectinload(Survey.questions)).where(Survey.id == survey_id)
    survey = (await session.execute(stmt)).scalar_one_or_none()
    if not survey:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Survey {survey_id} not found")
    if survey.status == SurveyStatus.CLOSED:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Survey is closed")

    response = SurveyResponse(
        survey_id=survey.id,
        respondent_name=body.respondent_name,
        respondent_email=body.respondent_email,
    )
    session.add(response)
    await session.flush()

    for ans in body.answers:
        answer = SurveyAnswer(
            response_id=response.id,
            question_id=ans.question_id,
            score=ans.score,
        )
        session.add(answer)

    await session.commit()
    return {"status": "success", "response_id": response.id}


@router.get("/surveys/{survey_id}/responses", response_model=list[SurveyResponseOut])
async def list_survey_responses(
    survey_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[SurveyResponse]:
    await require_owned(session, Survey, survey_id, tenant_id)
    stmt = (
        select(SurveyResponse)
        .options(selectinload(SurveyResponse.answers))
        .where(SurveyResponse.survey_id == survey_id)
        .order_by(SurveyResponse.id.desc())
    )
    return list((await session.execute(stmt)).scalars().all())


@router.post("/surveys/{survey_id}/dispatch", response_model=SurveyDispatchOut)
async def dispatch_survey(
    survey_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> SurveyDispatchOut:
    survey = await require_owned(session, Survey, survey_id, tenant_id)
    
    recipients = []
    if survey.course_id:
        stmt = (
            select(Student)
            .join(Enrollment, Student.id == Enrollment.student_id)
            .where(Enrollment.course_id == survey.course_id, Student.tenant_id == tenant_id)
        )
        students = (await session.execute(stmt)).scalars().all()
        for st in students:
            identifier = st.email or st.phone or f"{st.name} ({st.roll_no})"
            recipients.append(identifier)
    elif survey.regulation_id or survey.program_id:
        stmt = select(Student).where(Student.tenant_id == tenant_id)
        if survey.regulation_id:
            stmt = stmt.where(Student.regulation_id == survey.regulation_id)
        students = (await session.execute(stmt)).scalars().all()
        for st in students:
            identifier = st.email or st.phone or f"{st.name} ({st.roll_no})"
            recipients.append(identifier)
    else:
        stmt = select(Student).where(Student.tenant_id == tenant_id)
        students = (await session.execute(stmt)).scalars().all()
        for st in students:
            identifier = st.email or st.phone or f"{st.name} ({st.roll_no})"
            recipients.append(identifier)

    return SurveyDispatchOut(
        status="success",
        dispatched_count=len(recipients),
        recipients=recipients,
    )



@router.get("/courses/{course_id}/indirect-attainment", response_model=list[IndirectCOAttainmentOut])
async def get_course_indirect_attainment(
    course_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[IndirectCOAttainmentOut]:
    course = await require_owned(session, Course, course_id, tenant_id)

    # Get regulation attainment config
    cfg_stmt = select(AttainmentConfig).where(AttainmentConfig.regulation_id == course.regulation_id)
    cfg = (await session.execute(cfg_stmt)).scalar_one_or_none()
    params = AttainmentParams(
        target_pct=cfg.target_pct if cfg else 60.0,
        l1_min=cfg.l1_min if cfg else 50.0,
        l2_min=cfg.l2_min if cfg else 60.0,
        l3_min=cfg.l3_min if cfg else 70.0,
        method=cfg.method.value if cfg else "band",
    )
    direct_weight = cfg.direct_weight if cfg else 1.0
    indirect_weight = cfg.indirect_weight if cfg else 0.0

    # Fetch COs for this course
    cos_stmt = select(CO).where(CO.course_id == course_id).order_by(CO.code)
    cos = (await session.execute(cos_stmt)).scalars().all()

    # Fetch surveys linked to this course
    surveys_stmt = select(Survey).where(Survey.course_id == course_id, Survey.tenant_id == tenant_id)
    surveys = (await session.execute(surveys_stmt)).scalars().all()
    survey_ids = [s.id for s in surveys]

    from app.services.attainment import compute_course_co
    co_results = await compute_course_co(session, tenant_id, course)

    out = []
    for co in cos:
        direct_res = next((r for r in co_results if r.co_id == co.id), None)
        direct_level = direct_res.level if direct_res else None

        # Compute indirect level from survey answers mapped to this co_id
        if survey_ids:
            ans_stmt = (
                select(SurveyAnswer.score)
                .join(SurveyQuestion, SurveyAnswer.question_id == SurveyQuestion.id)
                .where(
                    SurveyQuestion.survey_id.in_(survey_ids),
                    SurveyQuestion.co_id == co.id
                )
            )
            scores = list((await session.execute(ans_stmt)).scalars().all())
            indirect_level, _ = compute_indirect_level(scores, params)
            resp_cnt = len(scores)
        else:
            indirect_level = None
            resp_cnt = 0

        combined_level = blend_direct_indirect(direct_level, indirect_level, direct_weight, indirect_weight)

        out.append(
            IndirectCOAttainmentOut(
                co_id=co.id,
                code=co.code,
                direct_level=direct_level,
                indirect_level=indirect_level,
                combined_level=combined_level,
                response_count=resp_cnt,
            )
        )
    return out


@router.get("/regulations/{regulation_id}/indirect-po-attainment", response_model=list[IndirectPOAttainmentOut])
async def get_regulation_indirect_po_attainment(
    regulation_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[IndirectPOAttainmentOut]:
    regulation = await require_owned(session, Regulation, regulation_id, tenant_id)

    # Get regulation attainment config
    cfg_stmt = select(AttainmentConfig).where(AttainmentConfig.regulation_id == regulation_id)
    cfg = (await session.execute(cfg_stmt)).scalar_one_or_none()
    params = AttainmentParams(
        target_pct=cfg.target_pct if cfg else 60.0,
        l1_min=cfg.l1_min if cfg else 50.0,
        l2_min=cfg.l2_min if cfg else 60.0,
        l3_min=cfg.l3_min if cfg else 70.0,
        method=cfg.method.value if cfg else "band",
    )
    direct_weight = cfg.direct_weight if cfg is not None else 0.8
    indirect_weight = cfg.indirect_weight if cfg is not None else 0.2

    # Compute Direct PO attainment
    from app.services.attainment import compute_po
    po_rows, pso_rows = await compute_po(session, tenant_id, regulation_id)
    direct_po_map = {p.id: p.level for p in po_rows + pso_rows}

    # Get POs for regulation
    pos_stmt = select(PO).where(PO.regulation_id == regulation_id).order_by(PO.code)
    pos = (await session.execute(pos_stmt)).scalars().all()

    # Fetch surveys linked to regulation
    surveys_stmt = select(Survey).where(
        Survey.regulation_id == regulation_id,
        Survey.tenant_id == tenant_id
    )
    surveys = (await session.execute(surveys_stmt)).scalars().all()
    survey_ids = [s.id for s in surveys]

    out = []
    for po in pos:
        direct_level = direct_po_map.get(po.id)

        scores = []
        if survey_ids:
            ans_stmt = (
                select(SurveyAnswer.score)
                .join(SurveyQuestion, SurveyAnswer.question_id == SurveyQuestion.id)
                .where(
                    SurveyQuestion.survey_id.in_(survey_ids),
                    SurveyQuestion.po_id == po.id
                )
            )
            scores = list((await session.execute(ans_stmt)).scalars().all())

        if scores:
            indirect_level, _ = compute_indirect_level(scores, params)
            resp_cnt = len(scores)
        else:
            indirect_level = None
            resp_cnt = 0

        combined_level = blend_direct_indirect(direct_level, indirect_level, direct_weight, indirect_weight)

        out.append(
            IndirectPOAttainmentOut(
                po_id=po.id,
                code=po.code,
                direct_level=direct_level,
                indirect_level=indirect_level,
                combined_level=combined_level,
                response_count=resp_cnt,
            )
        )

    return out
