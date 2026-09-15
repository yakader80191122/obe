from fastapi import APIRouter, Depends, HTTPException, File, UploadFile, Form, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from pypdf import PdfReader
import io
import json
import logging

from app.db import get_session
from app.enums import Role, Bloom
from app.models import CO, Course, User
from app.agent.llm import get_llm_client, LLMClient
from app.tenancy import get_tenant_id, require_course_access, require_owned, require_roles, scoped
from app.schemas.ai import SmartTagQuestionOut, GenerateQuestionsIn, GeneratedQuestionOut

logger = logging.getLogger(__name__)
router = APIRouter(tags=["ai"])
_staff = require_roles(Role.IQAC, Role.HOD, Role.FACULTY)

import re

def _clean_json(raw: str) -> str:
    s = raw.strip()
    if s.startswith("```"):
        s = re.sub(r"^```(?:json)?\s*", "", s, flags=re.IGNORECASE)
        s = re.sub(r"\s*```$", "", s)
    start = s.find("{")
    end = s.rfind("}")
    if start != -1 and end != -1 and end >= start:
        s = s[start:end+1]
    return s

def extract_text_from_pdf(content: bytes) -> str:
    try:
        pdf_file = io.BytesIO(content)
        reader = PdfReader(pdf_file)
        text = ""
        for page in reader.pages:
            t = page.extract_text()
            if t:
                text += t + "\n"
        return text
    except Exception as e:
        logger.error(f"Failed to parse PDF: {str(e)}")
        raise HTTPException(status_code=400, detail="Failed to extract text from uploaded PDF file.")

@router.post("/courses/{course_id}/ai/smart-tag", response_model=list[SmartTagQuestionOut])
async def ai_smart_tag(
    course_id: int,
    paper_text: str | None = Form(None),
    file: UploadFile | None = File(None),
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    llm: LLMClient = Depends(get_llm_client),
    user: User = Depends(_staff)
) -> list[SmartTagQuestionOut]:
    await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course_id, user, tenant_id)

    # 1. Retrieve the text to tag
    text_content = ""
    if paper_text:
        text_content = paper_text.strip()
    elif file:
        content = await file.read()
        filename = file.filename.lower() if file.filename else ""
        if filename.endswith(".pdf"):
            text_content = extract_text_from_pdf(content)
        elif filename.endswith(".txt") or filename.endswith(".md"):
            text_content = content.decode("utf-8", errors="ignore")
        else:
            raise HTTPException(status_code=400, detail="Unsupported file format. Please upload a PDF, TXT, or MD file.")
    
    if not text_content:
        raise HTTPException(status_code=400, detail="No exam paper text or file provided.")

    # 2. Fetch all Course Outcomes for the course
    cos_stmt = scoped(select(CO), CO, tenant_id).where(CO.course_id == course_id)
    cos = (await session.execute(cos_stmt)).scalars().all()
    if not cos:
        raise HTTPException(status_code=400, detail="Please define Course Outcomes (COs) for this course first before mapping questions.")

    cos_list_string = "\n".join([f"- Code: {c.code} (ID: {c.id}) | Statement: {c.statement} | Bloom: {c.bloom.value}" for c in cos])
    co_code_to_id = {c.code.upper(): c.id for c in cos}
    co_code_to_code = {c.code.upper(): c.code for c in cos}

    # 3. Construct System and User Prompts
    system_prompt = (
        "You are an expert Outcome-Based Education (OBE) AI assistant.\n"
        "Your task is to parse the text of an exam paper and map each question to the most likely Course Outcome (CO) and Bloom's Taxonomy cognitive level (k1, k2, k3, k4, k5, k6).\n\n"
        "Allowed Course Outcomes (COs) to map to:\n"
        f"{cos_list_string}\n\n"
        "Bloom levels:\n"
        "- k1: Remember (e.g. define, list, state)\n"
        "- k2: Understand (e.g. explain, describe, discuss)\n"
        "- k3: Apply (e.g. solve, compute, implement, calculate)\n"
        "- k4: Analyze (e.g. compare, analyze, distinguish)\n"
        "- k5: Evaluate (e.g. justify, evaluate, verify)\n"
        "- k6: Create (e.g. design, construct, develop)\n\n"
        "You must parse the text of the exam paper and identify all individual questions (including sub-questions, e.g. 1a, 1b).\n"
        "For each question, output:\n"
        "- \"number\": the question number (e.g. \"1a\", \"Q2\")\n"
        "- \"text\": the actual question text\n"
        "- \"max_marks\": the marks allotted (default to 2.0 or 5.0 if not specified in paper)\n"
        "- \"co_code\": must be EXACTLY one of the allowed CO codes (e.g. \"CO1\")\n"
        "- \"bloom\": the predicted Bloom's level code (must be lowercase k1, k2, k3, k4, k5, or k6)\n\n"
        "Respond ONLY as a JSON object with key \"questions\" containing the list of parsed questions. Do not include markdown formatting except the JSON."
    )

    user_prompt = f"Exam Paper Content:\n{text_content}"

    # 4. Call LLM
    try:
        raw_json, _ = await llm.complete_json_raw(system_prompt, user_prompt)
        clean = _clean_json(raw_json)
        data = json.loads(clean)
        parsed_qs = data.get("questions", [])
    except Exception as e:
        logger.error(f"LLM call failed: {str(e)}")
        raise HTTPException(status_code=502, detail=f"AI Agent failed to analyze the exam paper: {str(e)}")

    # 5. Format and validate the results against our DB outcomes
    results = []
    for pq in parsed_qs:
        number = str(pq.get("number", "Q")).strip()
        text = str(pq.get("text", "")).strip()
        max_marks = float(pq.get("max_marks", 5.0))
        bloom_val = str(pq.get("bloom", "k1")).strip().lower()
        co_code_input = str(pq.get("co_code", "")).strip().upper()

        # Map back to valid Bloom enum
        try:
            bloom = Bloom(bloom_val)
        except ValueError:
            bloom = Bloom.K1

        # Map back to valid CO ID
        co_id = co_code_to_id.get(co_code_input)
        co_code = co_code_to_code.get(co_code_input)

        if not co_id:
            co_id = cos[0].id
            co_code = cos[0].code

        results.append(
            SmartTagQuestionOut(
                number=number,
                text=text,
                max_marks=max_marks,
                co_id=co_id,
                co_code=co_code,
                bloom=bloom
            )
        )

    return results

@router.post("/courses/{course_id}/ai/generate-questions", response_model=list[GeneratedQuestionOut])
async def ai_generate_questions(
    course_id: int,
    body: GenerateQuestionsIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    llm: LLMClient = Depends(get_llm_client),
    user: User = Depends(_staff)
) -> list[GeneratedQuestionOut]:
    await require_owned(session, Course, course_id, tenant_id)
    await require_course_access(session, course_id, user, tenant_id)

    # 1. Fetch the target CO
    co = await require_owned(session, CO, body.co_id, tenant_id)
    if co.course_id != course_id:
        raise HTTPException(status_code=400, detail="CO does not belong to this course.")

    # 2. Construct System and User Prompts
    system_prompt = (
        "You are an expert Outcome-Based Education (OBE) assessment writer.\n"
        "Your task is to generate high-quality assessment questions that align exactly with the provided Course Outcome (CO) statement and parameters.\n\n"
        f"Target CO: {co.code} - {co.statement}\n"
        f"Target Bloom's Level: {body.bloom.value}\n"
        f"Question Type: {body.type} (mcq / short / case_study)\n"
        f"Difficulty: {body.difficulty} (easy / medium / hard)\n"
        f"Number of questions to generate: {body.count}\n\n"
        "Depending on the Question Type, generate:\n"
        "- For \"mcq\": A question with exactly 4 choices (labeled A, B, C, D), the correct choice (must be A, B, C, or D), and a short explanation.\n"
        "- For \"short\": A short answer question (typically 5-8 marks), a suggested model answer, and scoring criteria.\n"
        "- For \"case_study\": A practical case scenario (typically 10-15 marks), 2-3 follow-up questions, and their suggested model answers.\n\n"
        "Format the output as a JSON object with a single key \"questions\" containing a list of questions.\n"
        "Each question must have:\n"
        "- \"text\": the question prompt or case scenario\n"
        f"- \"bloom\": \"{body.bloom.value}\"\n"
        "- \"max_marks\": suggested marks (e.g., 2.0 for mcq, 5.0 for short, 10.0 for case study)\n"
        "- \"mcq\": null or object with keys \"options\" (list of 4 strings), \"correct_choice\" (A/B/C/D), \"explanation\"\n"
        "- \"short\": null or object with keys \"model_answer\", \"grading_criteria\"\n"
        "- \"case_study\": null or object with keys \"questions\" (list of strings), \"model_answers\" (list of strings)\n\n"
        "Respond ONLY as a JSON object with no wrapping markdown text."
    )

    user_prompt = f"Please generate {body.count} questions of type {body.type} matching these parameters."

    # 3. Call LLM
    try:
        raw_json, _ = await llm.complete_json_raw(system_prompt, user_prompt)
        clean = _clean_json(raw_json)
        data = json.loads(clean)
        generated_qs = data.get("questions", [])
    except Exception as e:
        logger.error(f"LLM call failed: {str(e)}")
        raise HTTPException(status_code=502, detail=f"AI Agent failed to generate questions: {str(e)}")

    # 4. Format the output
    results = []
    for gq in generated_qs:
        text = str(gq.get("text", "")).strip()
        bloom_val = str(gq.get("bloom", body.bloom.value)).strip().lower()
        max_marks = float(gq.get("max_marks", 5.0))

        try:
            bloom = Bloom(bloom_val)
        except ValueError:
            bloom = body.bloom

        mcq = None
        short = None
        case_study = None

        if body.type == "mcq" and gq.get("mcq"):
            mcq_data = gq["mcq"]
            mcq = {
                "options": list(mcq_data.get("options", [])),
                "correct_choice": str(mcq_data.get("correct_choice", "A")),
                "explanation": str(mcq_data.get("explanation", ""))
            }
        elif body.type == "short" and gq.get("short"):
            short_data = gq["short"]
            short = {
                "model_answer": str(short_data.get("model_answer", "")),
                "grading_criteria": str(short_data.get("grading_criteria", ""))
            }
        elif body.type == "case_study" and gq.get("case_study"):
            cs_data = gq["case_study"]
            case_study = {
                "questions": list(cs_data.get("questions", [])),
                "model_answers": list(cs_data.get("model_answers", []))
            }

        results.append(
            GeneratedQuestionOut(
                text=text,
                bloom=bloom,
                max_marks=max_marks,
                mcq=mcq,
                short=short,
                case_study=case_study
            )
        )

    return results


from app.models.org import Regulation
from app.models.cqi import CQIAction
from app.models.courses import CourseNote
from app.enums import CQIStatus
from app.schemas.ai import SsrDraftIn, SsrDraftOut
from app.services.attainment import compute_course_co

@router.post("/regulations/{regulation_id}/ssr-draft", response_model=SsrDraftOut)
async def generate_ssr_draft(
    regulation_id: int,
    body: SsrDraftIn,
    tenant_id: int = Depends(get_tenant_id),
    session: AsyncSession = Depends(get_session),
    llm: LLMClient = Depends(get_llm_client),
    user: User = Depends(_staff)
) -> SsrDraftOut:
    # 1. Fetch the regulation
    reg = await require_owned(session, Regulation, regulation_id, tenant_id)

    # 2. Fetch all courses in the regulation
    courses_stmt = scoped(select(Course), Course, tenant_id).where(Course.regulation_id == regulation_id)
    courses = (await session.execute(courses_stmt)).scalars().all()
    if not courses:
        raise HTTPException(status_code=400, detail="No courses found in this regulation to analyze.")
    course_ids = [c.id for c in courses]

    # 3. Aggregate attainment metrics
    course_summaries = []
    for c in courses:
        try:
            attainments = await compute_course_co(session, tenant_id, c)
            if attainments:
                co_attainments = [f"CO{a.co_id}: {round(a.level, 2) if a.level is not None else 'N/A'}" for a in attainments]
                course_summaries.append(f"- Course {c.code} ({c.title}): {', '.join(co_attainments)}")
            else:
                course_summaries.append(f"- Course {c.code} ({c.title}): No attainments calculated.")
        except Exception as e:
            course_summaries.append(f"- Course {c.code} ({c.title}): Attainment computation failed ({str(e)}).")

    course_data_string = "\n".join(course_summaries)

    # 4. Gathers approved CQI actions
    cqi_stmt = scoped(select(CQIAction), CQIAction, tenant_id).where(
        CQIAction.regulation_id == regulation_id,
        CQIAction.status == CQIStatus.APPROVED
    )
    cqis = (await session.execute(cqi_stmt)).scalars().all()

    filtered_cqis = []
    for cqi in cqis:
        match = False
        for yr in body.academic_years:
            if yr in cqi.term:
                match = True
                break
        if match:
            filtered_cqis.append(cqi)

    cqi_summaries = []
    for cqi in filtered_cqis:
        cqi_summaries.append(
            f"- Term: {cqi.term} | Target: {cqi.target_code} (observed: {cqi.observed_level}, target: {cqi.target_level}) | Diagnosis: {cqi.diagnosis} | Action: {cqi.action}"
        )
    cqi_data_string = "\n".join(cqi_summaries) if cqi_summaries else "No approved CQI actions found."

    # 5. Gathers faculty course notes/reflections
    notes_stmt = scoped(select(CourseNote, User.email), CourseNote, tenant_id).join(User, CourseNote.author_id == User.id).where(
        CourseNote.course_id.in_(course_ids)
    )
    notes_res = (await session.execute(notes_stmt)).all()

    filtered_notes = []
    for note, email in notes_res:
        match = False
        for yr in body.academic_years:
            if yr in note.term:
                match = True
                break
        if match:
            filtered_notes.append((note, email))

    note_summaries = []
    for note, email in filtered_notes:
        note_summaries.append(
            f"- Course Note | Term: {note.term} | Type: {note.note_type} | Faculty: {email} | Content: {note.content}"
        )
    notes_data_string = "\n".join(note_summaries) if note_summaries else "No faculty notes or course reflections found."

    # 6. Construct System and User Prompts
    criterion_name = "Criterion 2: Teaching-Learning and Evaluation" if body.criteria == "criterion_2_6" else "Criterion 6: Governance, Leadership and Management (Continuous Quality Improvement)"
    
    system_prompt = (
        "You are a senior academic quality controller and accreditation expert specializing in drafting self-study reports (SSR) for the National Assessment and Accreditation Council (NAAC) in India.\n\n"
        "Your task is to write a highly professional, academic, and cohesive narrative for a NAAC Criterion draft. The narrative must be fully grounded in the provided quantitative attainment data, approved Continuous Quality Improvement (CQI) actions, and qualitative faculty reflections.\n\n"
        f"Accreditation Target Regulation: {reg.code} - {reg.year}\n"
        f"Selected Academic Years: {', '.join(body.academic_years)}\n"
        f"Target NAAC Criterion: {criterion_name}\n\n"
        "Draft formatting guidelines:\n"
        "- Criterion 2.6 (Teaching-Learning and Evaluation - Student Performance and Learning Outcomes): Explain how COs/POs are evaluated, discuss overall attainment balance, identify strengths, and describe continuous feedback mechanisms.\n"
        "- Criterion 6.5 (Internal Quality Assurance System): Focus on CQI loops, describing how gaps in student attainment are diagnosed, what interventions are designed, and how the feedback loop is closed over the years.\n\n"
        "Structure the response with:\n"
        "1. Executive Summary\n"
        "2. Process Overview (how POs/COs are stated, evaluated, and mapped)\n"
        "3. Attainment Trend Analysis (synthesizing the 4-year trends)\n"
        "4. Corrective Action and Closed Loops (evidence of closing the quality loop)\n"
        "5. Qualitative Faculty Insights & Peer Learning\n\n"
        "Ensure the tone is reflective, positive, and compliant with NAAC expectations.\n"
        "Respond ONLY as a JSON object with key \"draft\" containing the generated Markdown narrative text. Do not include extra comments or markdown wrapping."
    )

    user_prompt = (
        f"Regulation: {reg.code}\n"
        f"Target years: {', '.join(body.academic_years)}\n\n"
        f"Course Attainments Data:\n{course_data_string}\n\n"
        f"Approved CQI Actions:\n{cqi_data_string}\n\n"
        f"Faculty Notes/Journal Reflections:\n{notes_data_string}\n\n"
        f"Additional Accreditation Directives:\n{body.additional_guidance or 'None'}\n\n"
        "Please write the SSR narrative draft now."
    )

    # 7. Call LLM
    try:
        raw_json, _ = await llm.complete_json_raw(system_prompt, user_prompt)
        clean = _clean_json(raw_json)
        data = json.loads(clean)
        draft_text = str(data.get("draft", ""))
    except Exception as e:
        logger.error(f"LLM call failed: {str(e)}")
        raise HTTPException(status_code=502, detail=f"AI Agent failed to draft SSR narrative: {str(e)}")

    if not draft_text:
        raise HTTPException(status_code=502, detail="AI Agent failed to return a narrative draft.")

    return SsrDraftOut(draft=draft_text)
