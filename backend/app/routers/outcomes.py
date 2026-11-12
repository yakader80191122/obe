import re
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.enums import Role
from app.models import College, Department, PEO, PEOMissionMap, PO, POPEOMap, Program, PSO, Regulation
from app.schemas.outcomes import (
    LoadPEOTemplateIn,
    LoadPOTemplateIn,
    LoadPSOTemplateIn,
    MissionStatementItem,
    PEOIn,
    PEOOut,
    PEOUpdateIn,
    PEOMissionMapIn,
    PEOMissionMapOut,
    POIn,
    POOut,
    POUpdateIn,
    POPEOMapIn,
    POPEOMapOut,
    PSOIn,
    PSOOut,
    PSOUpdateIn,
    RegulationMissionsOut,
)
from app.tenancy import get_tenant_id, require_owned, require_roles, scoped

router = APIRouter(tags=["outcomes"])
_staff = require_roles(Role.IQAC, Role.HOD)
_read_roles = require_roles(Role.IQAC, Role.HOD, Role.MODULE_COORDINATOR, Role.BOS, Role.FACULTY)


UG_PEO_TEMPLATES = [
    {
        "code": "PEO1",
        "statement": "Professional Career: Graduates will achieve successful careers in engineering and computing, applying core principles, scalable architectures, and analytical problem-solving skills."
    },
    {
        "code": "PEO2",
        "statement": "Higher Studies & Continuous Learning: Graduates will pursue advanced postgraduate studies, specialized certifications, and adapt to emerging scientific technologies through lifelong learning."
    },
    {
        "code": "PEO3",
        "statement": "Ethical Leadership & Multidisciplinary Teamwork: Graduates will demonstrate professional ethics, clear technical communication, and collaborative leadership in diverse global organizations."
    },
    {
        "code": "PEO4",
        "statement": "Innovation & Social Responsibility: Graduates will formulate sustainable technological innovations, engage in entrepreneurship, and address critical environmental and societal challenges."
    }
]

PG_PEO_TEMPLATES = [
    {
        "code": "PEO1",
        "statement": "Advanced Research & Domain Mastery: Postgraduates will apply deep theoretical foundations and specialized research methodologies to address complex domain-specific challenges."
    },
    {
        "code": "PEO2",
        "statement": "Innovation, Scholarship & Publications: Postgraduates will formulate novel algorithms, author peer-reviewed scholarly publications, and create patented intellectual property."
    },
    {
        "code": "PEO3",
        "statement": "Strategic & Ethical Leadership: Postgraduates will steer advanced R&D projects and academic initiatives with high professional integrity, mentorship, and societal consciousness."
    }
]

UG_PO_TEMPLATES = [
    {
        "code": "PO1",
        "statement": "Engineering Knowledge: Apply the knowledge of mathematics, science, engineering fundamentals, and an engineering specialization to the solution of complex engineering problems."
    },
    {
        "code": "PO2",
        "statement": "Problem Analysis: Identify, formulate, review research literature, and analyze complex engineering problems reaching substantiated conclusions using first principles of mathematics, natural sciences, and engineering sciences."
    },
    {
        "code": "PO3",
        "statement": "Design/Development of Solutions: Design solutions for complex engineering problems and design system components or processes that meet the specified needs with appropriate consideration for public health and safety, and cultural, societal, and environmental considerations."
    },
    {
        "code": "PO4",
        "statement": "Conduct Investigations of Complex Problems: Use research-based knowledge and research methods including design of experiments, analysis and interpretation of data, and synthesis of the information to provide valid conclusions."
    },
    {
        "code": "PO5",
        "statement": "Modern Tool Usage: Create, select, and apply appropriate techniques, resources, and modern engineering and IT tools including prediction and modeling to complex engineering activities with an understanding of the limitations."
    },
    {
        "code": "PO6",
        "statement": "The Engineer and Society: Apply reasoning informed by the contextual knowledge to assess societal, health, safety, legal and cultural issues and the consequent responsibilities relevant to the professional engineering practice."
    },
    {
        "code": "PO7",
        "statement": "Environment and Sustainability: Understand the impact of the professional engineering solutions in societal and environmental contexts, and demonstrate the knowledge of, and need for sustainable development."
    },
    {
        "code": "PO8",
        "statement": "Ethics: Apply ethical principles and commit to professional ethics and responsibilities and norms of the engineering practice."
    },
    {
        "code": "PO9",
        "statement": "Individual and Team Work: Function effectively as an individual, and as a member or leader in diverse teams, and in multidisciplinary settings."
    },
    {
        "code": "PO10",
        "statement": "Communication: Communicate effectively on complex engineering activities with the engineering community and with society at large, such as, being able to comprehend and write effective reports and design documentation, make effective presentations, and give and receive clear instructions."
    },
    {
        "code": "PO11",
        "statement": "Project Management and Finance: Demonstrate knowledge and understanding of the engineering and management principles and apply these to one’s own work, as a member and leader in a team, to manage projects and in multidisciplinary environments."
    },
    {
        "code": "PO12",
        "statement": "Life-long Learning: Recognize the need for, and have the preparation and ability to engage in independent and life-long learning in the broadest context of technological change."
    }
]

PG_PO_TEMPLATES = [
    {
        "code": "PO1",
        "statement": "Scholarship of Knowledge: Acquire in-depth knowledge of computing discipline, critically evaluate existing literature, and synthesize wider knowledge to solve advanced research problems."
    },
    {
        "code": "PO2",
        "statement": "Critical Problem Solving: Analyze complex technological and algorithmic challenges critically, making innovative decisions with intellectual rigor and empirical evidence."
    },
    {
        "code": "PO3",
        "statement": "Collaborative & Multidisciplinary Practice: Collaborate effectively within multidisciplinary engineering and scientific research teams to deliver impactful innovations."
    },
    {
        "code": "PO4",
        "statement": "Research Methodology: Formulate original research hypotheses, design rigorous experimental setups, evaluate statistical evidence, and author scholarly scientific literature."
    },
    {
        "code": "PO5",
        "statement": "Scientific Communication: Communicate advanced technical concepts effectively with clarity through scientific publications, peer-reviewed journals, and international conferences."
    },
    {
        "code": "PO6",
        "statement": "Lifelong Learning & Intellectual Property: Pursue self-directed lifelong learning, uphold professional integrity, and protect and commercialize intellectual property."
    }
]

UG_PSO_TEMPLATES = [
    {
        "code": "PSO1",
        "statement": "Software Engineering & Cloud Infrastructure: Analyze, architect, and deploy high-performance scalable software systems utilizing modern full-stack, distributed cloud, and microservices frameworks."
    },
    {
        "code": "PSO2",
        "statement": "Intelligent Systems & Algorithmic Design: Formulate and implement intelligent data-driven solutions using advanced data structures, machine learning algorithms, and secure computational models."
    }
]

PG_PSO_TEMPLATES = [
    {
        "code": "PSO1",
        "statement": "Deep Learning & Advanced Artificial Intelligence: Design, train, and optimize state-of-the-art deep neural networks and generative AI models for complex real-world perceptual and predictive tasks."
    },
    {
        "code": "PSO2",
        "statement": "Scalable Big Data Architecture: Architect end-to-end distributed data pipelines, streaming architectures, and high-throughput big data processing clusters."
    }
]

ARTS_COMMERCE_PEO_TEMPLATES = [
    {
        "code": "PEO1",
        "statement": "Disciplinary Mastery & Career Readiness: Establish successful careers across corporate enterprises, public administration, academia, and social institutions through strong foundational knowledge."
    },
    {
        "code": "PEO2",
        "statement": "Research, Policy & Higher Studies: Pursue postgraduate research, civil services, or professional certifications while contributing evidence-based solutions to societal and economic challenges."
    },
    {
        "code": "PEO3",
        "statement": "Ethical Citizenship & Inclusive Leadership: Demonstrate constitutional values, multicultural empathy, civic responsibility, and ethical decision-making in diverse workplaces and communities."
    },
    {
        "code": "PEO4",
        "statement": "Continuous Inquiry & Adaptability: Engage in self-directed lifelong learning and critical reflection to adapt to evolving global, digital, and cultural landscapes."
    },
]

ARTS_UG_PO_TEMPLATES = [
    {
        "code": "PO1",
        "statement": "Disciplinary Knowledge & Academic Foundation: Demonstrate comprehensive conceptual and procedural mastery across core arts, humanities, or scientific disciplines."
    },
    {
        "code": "PO2",
        "statement": "Critical Thinking & Analytical Inquiry: Evaluate theoretical frameworks, empirical evidence, and socio-cultural phenomena using logical and scientific reasoning."
    },
    {
        "code": "PO3",
        "statement": "Effective Communication & Digital Fluency: Articulate ideas persuasively in written, oral, and multimedia formats while leveraging contemporary digital tools responsibly."
    },
    {
        "code": "PO4",
        "statement": "Research & Field Investigation: Formulate research questions, gather primary and secondary data, interpret qualitative/quantitative findings, and synthesize coherent conclusions."
    },
    {
        "code": "PO5",
        "statement": "Ethics, Human Values & Constitutional Responsibility: Uphold academic integrity, social justice, gender sensitivity, and constitutional ethics in academic and public life."
    },
    {
        "code": "PO6",
        "statement": "Multicultural Competence & Community Engagement: Collaborate sensitively across diverse linguistic, cultural, and socioeconomic contexts, contributing to extension and community initiatives."
    },
    {
        "code": "PO7",
        "statement": "Environmental Sustainability Awareness: Understand ecological challenges and apply sustainable practices in personal, community, and professional spheres."
    },
    {
        "code": "PO8",
        "statement": "Self-Directed & Lifelong Learning: Cultivate intellectual curiosity and continuous skill upgradation for higher studies, civic participation, and evolving career pathways."
    },
]

COMMERCE_UG_PO_TEMPLATES = [
    {
        "code": "PO1",
        "statement": "Business, Accounting & Financial Acumen: Apply core principles of financial accounting, taxation, economics, and corporate law to real-world organizational decisions."
    },
    {
        "code": "PO2",
        "statement": "Quantitative & Data-Driven Decision Making: Analyze financial statements, market metrics, and business analytics using statistical and spreadsheet modeling tools."
    },
    {
        "code": "PO3",
        "statement": "Corporate Governance & Business Ethics: Practice statutory compliance, audit integrity, transparency, and ethical stakeholder stewardship in commercial environments."
    },
    {
        "code": "PO4",
        "statement": "Business Communication & Team Leadership: Deliver clear executive reports, client presentations, and collaborative negotiations across cross-functional business teams."
    },
    {
        "code": "PO5",
        "statement": "Entrepreneurship & Strategic Thinking: Identify market opportunities, evaluate business risk, and formulate viable enterprise or organizational growth plans."
    },
    {
        "code": "PO6",
        "statement": "Global Markets & Regulatory Awareness: Interpret macroeconomic policy, international trade norms, and regulatory frameworks impacting domestic and global commerce."
    },
    {
        "code": "PO7",
        "statement": "Digital Commerce & Enterprise Systems: Utilize modern ERP, FinTech, e-commerce, and digital productivity platforms effectively in business workflows."
    },
    {
        "code": "PO8",
        "statement": "Sustainable Business & Lifelong Learning: Promote ESG/CSR accountability and pursue ongoing professional certifications (CA, CMA, CS, ACCA, CFA) and lifelong learning."
    },
]

ARTS_COMMERCE_PG_PO_TEMPLATES = [
    {
        "code": "PO1",
        "statement": "Advanced Specialized Scholarship: Exhibit deep theoretical and applied expertise in the chosen arts, science, or commerce specialization at a scholarly standard."
    },
    {
        "code": "PO2",
        "statement": "Research Design & Methodological Rigor: Conduct independent empirical or archival research using validated qualitative, econometric, or scientific methodologies."
    },
    {
        "code": "PO3",
        "statement": "Critical Policy & Problem Synthesis: Synthesize complex interdisciplinary evidence to formulate actionable recommendations for industry, governance, or academia."
    },
    {
        "code": "PO4",
        "statement": "Publication & Executive Communication: Author peer-reviewed manuscripts, policy briefs, and analytical reports with precision and intellectual honesty."
    },
    {
        "code": "PO5",
        "statement": "Ethical Governance & Societal Stewardship: Lead teams and institutions with strict adherence to research ethics, inclusivity, and sustainable societal impact."
    },
    {
        "code": "PO6",
        "statement": "Autonomous Innovation & Lifelong Scholarship: Sustain independent scholarly inquiry, entrepreneurial initiative, or doctoral-level progression."
    },
]

ARTS_PSO_TEMPLATES = [
    {
        "code": "PSO1",
        "statement": "Applied Analytical & Laboratory/Field Inquiry: Design empirical investigations, interpret primary evidence, and apply disciplinary methodologies to contemporary scientific or social questions."
    },
    {
        "code": "PSO2",
        "statement": "Vocational Readiness, Extension & Interdisciplinary Practice: Translate theoretical training into community extension, creative communication, data literacy, and workplace competencies."
    },
]

COMMERCE_PSO_TEMPLATES = [
    {
        "code": "PSO1",
        "statement": "Accounting, Taxation & Statutory Compliance: Prepare audited financial statements, tax computations, and regulatory filings compliant with prevailing Indian and international standards."
    },
    {
        "code": "PSO2",
        "statement": "Financial Analytics, Banking & Enterprise Strategy: Evaluate capital investments, portfolio risk, and digital commerce operations using quantitative financial tools."
    },
]


def _normalize_stream(stream: str | None) -> str:
    raw = (stream or "ENGINEERING").strip().upper()
    if raw in {"ARTS", "ARTS_SCIENCE", "ARTS & SCIENCE", "SCIENCE", "HUMANITIES"}:
        return "ARTS_SCIENCE"
    if raw in {"COMMERCE", "MGMT", "MANAGEMENT", "COMMERCE_MGMT"}:
        return "COMMERCE"
    return "ENGINEERING"


async def _apply_outcome_template(
    session: AsyncSession,
    model: type,
    regulation_id: int,
    tenant_id: int,
    templates: list[dict[str, str]],
) -> list:
    existing = await _list(session, model, regulation_id, tenant_id)
    existing_codes = {item.code.upper() for item in existing}
    for item in templates:
        if item["code"].upper() not in existing_codes:
            session.add(
                model(
                    regulation_id=regulation_id,
                    code=item["code"],
                    statement=item["statement"],
                    tenant_id=tenant_id,
                )
            )
    await session.commit()
    return await _list(session, model, regulation_id, tenant_id)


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
    return await _create(session, PEO, regulation_id, tenant_id, body.code.strip(), body.statement.strip())


@router.put("/regulations/{regulation_id}/peos/{peo_id}", response_model=PEOOut)
async def update_peo(regulation_id: int, peo_id: int, body: PEOUpdateIn,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> PEO:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    peo = await require_owned(session, PEO, peo_id, tenant_id)
    if peo.regulation_id != regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PEO not in this regulation")
    if body.code is not None:
        peo.code = body.code.strip()
    if body.statement is not None:
        peo.statement = body.statement.strip()
    await session.commit()
    await session.refresh(peo)
    return peo


@router.post("/regulations/{regulation_id}/peos/template", response_model=list[PEOOut],
             status_code=status.HTTP_201_CREATED)
async def load_peo_template(regulation_id: int, body: LoadPEOTemplateIn,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           _: object = Depends(_staff)) -> list[PEO]:
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    program = await require_owned(session, Program, reg.program_id, tenant_id)
    level = (body.level or program.level or "UG").upper()
    stream = _normalize_stream(body.stream)
    if stream in {"ARTS_SCIENCE", "COMMERCE"}:
        templates = ARTS_COMMERCE_PEO_TEMPLATES
    else:
        templates = PG_PEO_TEMPLATES if level == "PG" else UG_PEO_TEMPLATES
    return await _apply_outcome_template(session, PEO, regulation_id, tenant_id, templates)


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
    return await _create(session, PO, regulation_id, tenant_id, body.code.strip(), body.statement.strip())


@router.post("/regulations/{regulation_id}/pos/template", response_model=list[POOut],
             status_code=status.HTTP_201_CREATED)
async def load_po_template(regulation_id: int, body: LoadPOTemplateIn,
                          tenant_id: int = Depends(get_tenant_id),
                          session: AsyncSession = Depends(get_session),
                          _: object = Depends(_staff)) -> list[PO]:
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    program = await require_owned(session, Program, reg.program_id, tenant_id)
    level = (body.level or program.level or "UG").upper()
    stream = _normalize_stream(body.stream)
    if stream == "ARTS_SCIENCE":
        templates = ARTS_COMMERCE_PG_PO_TEMPLATES if level == "PG" else ARTS_UG_PO_TEMPLATES
    elif stream == "COMMERCE":
        templates = ARTS_COMMERCE_PG_PO_TEMPLATES if level == "PG" else COMMERCE_UG_PO_TEMPLATES
    else:
        templates = PG_PO_TEMPLATES if level == "PG" else UG_PO_TEMPLATES
    return await _apply_outcome_template(session, PO, regulation_id, tenant_id, templates)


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
    return await _create(session, PSO, regulation_id, tenant_id, body.code.strip(), body.statement.strip())


@router.post("/regulations/{regulation_id}/psos/template", response_model=list[PSOOut],
             status_code=status.HTTP_201_CREATED)
async def load_pso_template(regulation_id: int, body: LoadPSOTemplateIn,
                           tenant_id: int = Depends(get_tenant_id),
                           session: AsyncSession = Depends(get_session),
                           _: object = Depends(_staff)) -> list[PSO]:
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    program = await require_owned(session, Program, reg.program_id, tenant_id)
    level = (body.level or program.level or "UG").upper()
    stream = _normalize_stream(body.stream)
    if stream == "ARTS_SCIENCE":
        templates = ARTS_PSO_TEMPLATES
    elif stream == "COMMERCE":
        templates = COMMERCE_PSO_TEMPLATES
    else:
        templates = PG_PSO_TEMPLATES if level == "PG" else UG_PSO_TEMPLATES
    return await _apply_outcome_template(session, PSO, regulation_id, tenant_id, templates)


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


async def _apply_po_peo_alignments(
    session: AsyncSession,
    tenant_id: int,
    regulation_id: int,
    alignments: dict[str, list[str]],
    pos: list[PO],
    peos: list[PEO],
) -> list[POPEOMap]:
    po_by_code = {p.code.upper(): p.id for p in pos}
    peo_by_code = {p.code.upper(): p.id for p in peos}
    existing_stmt = (
        scoped(select(POPEOMap), POPEOMap, tenant_id)
        .join(PO, PO.id == POPEOMap.po_id)
        .where(PO.regulation_id == regulation_id)
    )
    existing_maps = (await session.execute(existing_stmt)).scalars().all()
    existing_pairs = {(m.po_id, m.peo_id) for m in existing_maps}

    for po_code, target_peos in alignments.items():
        po_id = po_by_code.get(po_code.upper())
        if not po_id:
            continue
        for peo_code in target_peos:
            peo_id = peo_by_code.get(peo_code.upper())
            if peo_id and (po_id, peo_id) not in existing_pairs:
                session.add(POPEOMap(po_id=po_id, peo_id=peo_id, tenant_id=tenant_id))
                existing_pairs.add((po_id, peo_id))

    await session.commit()
    return await list_po_peo_map(regulation_id, tenant_id, session, None)


@router.post("/regulations/{regulation_id}/po-peo-map/auto", response_model=list[POPEOMapOut])
async def auto_map_po_peo(regulation_id: int,
                          tenant_id: int = Depends(get_tenant_id),
                          session: AsyncSession = Depends(get_session),
                          _: object = Depends(_staff)) -> list[POPEOMap]:
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    program = await require_owned(session, Program, reg.program_id, tenant_id)
    level = (program.level or "UG").upper()

    pos = await _list(session, PO, regulation_id, tenant_id)
    peos = await _list(session, PEO, regulation_id, tenant_id)

    ug_alignments = {
        "PO1": ["PEO1", "PEO2"],
        "PO2": ["PEO1", "PEO2"],
        "PO3": ["PEO1", "PEO4"],
        "PO4": ["PEO2", "PEO4"],
        "PO5": ["PEO1", "PEO2"],
        "PO6": ["PEO3", "PEO4"],
        "PO7": ["PEO4"],
        "PO8": ["PEO3"],
        "PO9": ["PEO3"],
        "PO10": ["PEO1", "PEO3"],
        "PO11": ["PEO1", "PEO3"],
        "PO12": ["PEO2"],
    }

    pg_alignments = {
        "PO1": ["PEO1", "PEO2"],
        "PO2": ["PEO1", "PEO2"],
        "PO3": ["PEO3"],
        "PO4": ["PEO1", "PEO2"],
        "PO5": ["PEO2", "PEO3"],
        "PO6": ["PEO1", "PEO2", "PEO3"],
    }

    alignments = pg_alignments if level == "PG" else ug_alignments
    return await _apply_po_peo_alignments(session, tenant_id, regulation_id, alignments, pos, peos)


@router.post("/regulations/{regulation_id}/po-peo-map/ai-align", response_model=list[POPEOMapOut])
async def ai_map_po_peo(
    regulation_id: int,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> list[POPEOMap]:
    from app.agent.llm import NoProviderAvailable
    from app.agent.outcome_generator import align_po_peo_with_ai

    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    program = await require_owned(session, Program, reg.program_id, tenant_id)
    pos = await _list(session, PO, regulation_id, tenant_id)
    peos = await _list(session, PEO, regulation_id, tenant_id)
    if not pos or not peos:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Create both POs and PEOs before running AI alignment.")
    try:
        alignments, _ = await align_po_peo_with_ai(
            program_name=program.name,
            level=(program.level or "UG").upper(),
            pos=[{"code": p.code, "statement": p.statement} for p in pos],
            peos=[{"code": p.code, "statement": p.statement} for p in peos],
        )
    except NoProviderAvailable as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "No AI provider key configured. Set GROQ_API_KEY / OPENAI_API_KEY / Azure OpenAI, or use Auto-Align NBA PO-PEO Matrix.",
        ) from exc
    except Exception as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Failed to align PO-PEO matrix with AI: {exc}") from exc
    return await _apply_po_peo_alignments(session, tenant_id, regulation_id, alignments, pos, peos)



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


@router.put("/regulations/{regulation_id}/pos/{po_id}", response_model=POOut)
async def update_po(regulation_id: int, po_id: int, body: POUpdateIn,
                    tenant_id: int = Depends(get_tenant_id),
                    session: AsyncSession = Depends(get_session),
                    _: object = Depends(_staff)) -> PO:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    po = await require_owned(session, PO, po_id, tenant_id)
    if po.regulation_id != regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PO not in this regulation")
    if body.code is not None:
        po.code = body.code.strip()
    if body.statement is not None:
        po.statement = body.statement.strip()
    await session.commit()
    await session.refresh(po)
    return po


@router.put("/regulations/{regulation_id}/psos/{pso_id}", response_model=PSOOut)
async def update_pso(regulation_id: int, pso_id: int, body: PSOUpdateIn,
                     tenant_id: int = Depends(get_tenant_id),
                     session: AsyncSession = Depends(get_session),
                     _: object = Depends(_staff)) -> PSO:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    pso = await require_owned(session, PSO, pso_id, tenant_id)
    if pso.regulation_id != regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PSO not in this regulation")
    if body.code is not None:
        pso.code = body.code.strip()
    if body.statement is not None:
        pso.statement = body.statement.strip()
    await session.commit()
    await session.refresh(pso)
    return pso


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


def _parse_mission_statements(raw_text: str | None) -> list[MissionStatementItem]:
    if not raw_text:
        return []
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    results: list[MissionStatementItem] = []
    idx = 1
    for line in lines:
        m = re.match(r"^(?:M(?:ission)?\s*(\d+)[\s:.-]+|(\d+)[\s:.-]+)(.*)$", line, re.IGNORECASE)
        if m:
            num = m.group(1) or m.group(2)
            code = f"M{num}"
            content = m.group(3).strip()
            results.append(MissionStatementItem(code=code, statement=content if content else line))
        else:
            results.append(MissionStatementItem(code=f"M{idx}", statement=line))
            idx += 1
    return results


@router.get("/regulations/{regulation_id}/missions", response_model=RegulationMissionsOut)
async def get_regulation_missions(regulation_id: int,
                                  tenant_id: int = Depends(get_tenant_id),
                                  session: AsyncSession = Depends(get_session),
                                  _: object = Depends(_read_roles)) -> RegulationMissionsOut:
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    prog = await require_owned(session, Program, reg.program_id, tenant_id)
    dept = await require_owned(session, Department, prog.department_id, tenant_id)
    college = (await session.execute(select(College).where(College.id == dept.tenant_id))).scalar_one_or_none()
    college_mission = college.mission if college else None

    # Use department mission as primary anchor for NBA Criterion 1.5; fallback to program
    source_mission = dept.mission or prog.mission or college_mission or ""
    parsed = _parse_mission_statements(source_mission)
    if not parsed and (dept.mission or prog.mission):
        raw = dept.mission or prog.mission or ""
        parsed = [MissionStatementItem(code="M1", statement=raw)]

    return RegulationMissionsOut(
        regulation_id=reg.id,
        program_id=prog.id,
        program_name=prog.name,
        level=prog.level,
        department_id=dept.id,
        department_name=dept.name,
        college_mission=college_mission,
        department_mission=dept.mission,
        program_mission=prog.mission,
        parsed_statements=parsed
    )


@router.get("/regulations/{regulation_id}/peo-mission-map", response_model=list[PEOMissionMapOut])
async def list_peo_mission_map(regulation_id: int,
                              tenant_id: int = Depends(get_tenant_id),
                              session: AsyncSession = Depends(get_session),
                              _: object = Depends(_read_roles)) -> list[PEOMissionMap]:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    stmt = (
        scoped(select(PEOMissionMap), PEOMissionMap, tenant_id)
        .where(PEOMissionMap.regulation_id == regulation_id)
        .order_by(PEOMissionMap.peo_id, PEOMissionMap.mission_code)
    )
    return list((await session.execute(stmt)).scalars().all())


@router.post("/regulations/{regulation_id}/peo-mission-map", response_model=PEOMissionMapOut)
async def save_peo_mission_weight(regulation_id: int, body: PEOMissionMapIn,
                                 tenant_id: int = Depends(get_tenant_id),
                                 session: AsyncSession = Depends(get_session),
                                 _: object = Depends(_staff)) -> PEOMissionMap:
    await require_owned(session, Regulation, regulation_id, tenant_id)
    peo = await require_owned(session, PEO, body.peo_id, tenant_id)
    if peo.regulation_id != regulation_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PEO not in this regulation")

    existing = (await session.execute(
        scoped(select(PEOMissionMap), PEOMissionMap, tenant_id)
        .where(PEOMissionMap.peo_id == body.peo_id, PEOMissionMap.mission_code == body.mission_code)
    )).scalar_one_or_none()

    if body.weight <= 0:
        if existing:
            await session.delete(existing)
            await session.commit()
        raise HTTPException(status.HTTP_200_OK, "Mapping cleared")

    if existing:
        existing.weight = body.weight
        existing.rationale = body.rationale
        await session.commit()
        await session.refresh(existing)
        return existing
    else:
        new_map = PEOMissionMap(
            regulation_id=regulation_id,
            peo_id=body.peo_id,
            mission_code=body.mission_code,
            weight=body.weight,
            rationale=body.rationale,
            tenant_id=tenant_id
        )
        session.add(new_map)
        await session.commit()
        await session.refresh(new_map)
        return new_map


@router.delete("/regulations/{regulation_id}/peo-mission-map/{peo_id}/{mission_code}",
               status_code=status.HTTP_204_NO_CONTENT)
async def delete_peo_mission_weight(regulation_id: int, peo_id: int, mission_code: str,
                                   tenant_id: int = Depends(get_tenant_id),
                                   session: AsyncSession = Depends(get_session),
                                   _: object = Depends(_staff)):
    await require_owned(session, Regulation, regulation_id, tenant_id)
    existing = (await session.execute(
        scoped(select(PEOMissionMap), PEOMissionMap, tenant_id)
        .where(PEOMissionMap.peo_id == peo_id, PEOMissionMap.mission_code == mission_code)
    )).scalar_one_or_none()
    if existing:
        await session.delete(existing)
        await session.commit()


@router.delete("/regulations/{regulation_id}/po-peo-map/{po_id}/{peo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_po_peo_map(regulation_id: int, po_id: int, peo_id: int,
                            tenant_id: int = Depends(get_tenant_id),
                            session: AsyncSession = Depends(get_session),
                            _: object = Depends(_staff)):
    await require_owned(session, Regulation, regulation_id, tenant_id)
    existing = (await session.execute(
        scoped(select(POPEOMap), POPEOMap, tenant_id)
        .where(POPEOMap.po_id == po_id, POPEOMap.peo_id == peo_id)
    )).scalar_one_or_none()
    if existing:
        await session.delete(existing)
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

    from app.agent.co_generator import _clean_json

    llm = get_llm_client()
    try:
        content, _ = await llm.complete_json_raw(system, user)
        data = json.loads(_clean_json(content))
        analysis = data.get("analysis", "Error in generating analysis.")
    except Exception as e:
        analysis = f"Analysis failed: {str(e)}"

    return {"analysis": analysis}


from app.agent.llm import NoProviderAvailable
from app.agent.outcome_generator import generate_outcomes_with_ai
from app.schemas.outcomes import GenerateOutcomesAIIn, OutcomeAIDraftOut, OutcomeAIGenerateOut


async def _generate_outcomes_ai_for_reg(
    session: AsyncSession,
    tenant_id: int,
    regulation_id: int,
    kind: str,
    body: GenerateOutcomesAIIn | None,
) -> OutcomeAIGenerateOut:
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)
    prog = await require_owned(session, Program, reg.program_id, tenant_id)
    dept = await require_owned(session, Department, prog.department_id, tenant_id)
    college = (await session.execute(select(College).where(College.id == dept.tenant_id))).scalar_one_or_none()
    payload = body or GenerateOutcomesAIIn()
    try:
        items, provider = await generate_outcomes_with_ai(
            kind="PEO" if kind == "PEO" else ("PO" if kind == "PO" else "PSO"),
            program_name=prog.name,
            level=(prog.level or "UG").upper(),
            degree=prog.degree,
            department_name=dept.name,
            stream=payload.stream,
            college_name=college.name if college else None,
            college_vision=college.vision if college else None,
            college_mission=college.mission if college else None,
            department_vision=dept.vision,
            department_mission=dept.mission,
            program_vision=prog.vision,
            program_mission=prog.mission,
            guidance=payload.guidance,
        )
    except NoProviderAvailable as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "No AI provider key is configured yet. Set GROQ_API_KEY / NVIDIA_API_KEY / OPENROUTER_API_KEY / Azure OpenAI, or use Load Template.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            f"Failed to generate {kind}s with AI: {exc}",
        ) from exc
    return OutcomeAIGenerateOut(
        provider=provider,
        items=[OutcomeAIDraftOut(**item.model_dump()) for item in items],
    )


@router.post("/regulations/{regulation_id}/peos/ai-generate", response_model=OutcomeAIGenerateOut)
async def generate_peos_ai(
    regulation_id: int,
    body: GenerateOutcomesAIIn | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> OutcomeAIGenerateOut:
    return await _generate_outcomes_ai_for_reg(session, tenant_id, regulation_id, "PEO", body)


@router.post("/regulations/{regulation_id}/pos/ai-generate", response_model=OutcomeAIGenerateOut)
async def generate_pos_ai(
    regulation_id: int,
    body: GenerateOutcomesAIIn | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> OutcomeAIGenerateOut:
    return await _generate_outcomes_ai_for_reg(session, tenant_id, regulation_id, "PO", body)


@router.post("/regulations/{regulation_id}/psos/ai-generate", response_model=OutcomeAIGenerateOut)
async def generate_psos_ai(
    regulation_id: int,
    body: GenerateOutcomesAIIn | None = None,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    _: object = Depends(_staff),
) -> OutcomeAIGenerateOut:
    return await _generate_outcomes_ai_for_reg(session, tenant_id, regulation_id, "PSO", body)




