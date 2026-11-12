import json
import logging
from typing import Literal

from pydantic import BaseModel

from app.agent.co_generator import _clean_json
from app.agent.llm import NoProviderAvailable, get_llm_client

logger = logging.getLogger(__name__)


class GeneratedOutcomeItem(BaseModel):
    code: str
    statement: str
    rationale: str | None = None


class _GeneratedOutcomeList(BaseModel):
    items: list[GeneratedOutcomeItem]


_PEO_SYSTEM_PROMPT = """You are a senior Outcome-Based Education (OBE) & NBA/NAAC accreditation expert.
Generate 4 tailored Programme Educational Objectives (PEO1 to PEO4) describing what graduates of THIS specific degree program will achieve 3 to 5 years post-graduation.
Guidelines:
- Tailor every PEO specifically to the Program Name, Degree, Level (UG/PG), Academic Stream, Department Vision & Mission, and Institutional Vision & Mission provided.
- Never use generic filler from unrelated disciplines (for example, do not mention software/engineering for Commerce/Arts/Civil/ECE unless relevant).
- Align with M1/M2/M3 mission themes (Career Excellence, Higher Studies/Research, Ethical Leadership/Teamwork, Innovation/Societal Impact).
- Output strictly JSON: {"items": [{"code": "PEO1", "statement": "...", "rationale": "Aligns with M1 & ..."}, ...]}"""

_PSO_SYSTEM_PROMPT = """You are a senior Outcome-Based Education (OBE) & NBA/NAAC accreditation expert.
Generate 2 to 3 domain-specific Programme Specific Outcomes (PSO1 to PSO3) defining the specialized technical, analytical, or professional skills graduates achieve exclusively in THIS specific program.
Guidelines:
- Tailor every PSO directly to the Program Name, Degree, Level (UG/PG), Academic Stream, and Department Vision & Mission provided.
- Use measurable action verbs (Analyze, Design, Formulate, Evaluate, Develop, Interpret).
- Output strictly JSON: {"items": [{"code": "PSO1", "statement": "...", "rationale": "..."}, ...]}"""


_PO_SYSTEM_PROMPT = """You are a senior Outcome-Based Education (OBE) & NBA/NAAC accreditation expert.
Generate tailored Programme Outcomes (POs) describing the graduate attributes students achieve at the time of graduation for THIS specific program.
Guidelines:
- For Engineering UG generate 12 POs (PO1 to PO12); for Engineering PG generate 6 research POs (PO1 to PO6); for Arts & Science / Commerce UG generate 8 POs (PO1 to PO8) and PG generate 6 POs (PO1 to PO6).
- Tailor each PO directly to the Program Name, Degree, Level (UG/PG), Academic Stream, Department Vision & Mission, and Institutional Vision & Mission provided.
- Output strictly JSON: {"items": [{"code": "PO1", "statement": "...", "rationale": "..."}, ...]}"""

_SYSTEM_PROMPTS: dict[str, str] = {
    "PEO": _PEO_SYSTEM_PROMPT,
    "PO": _PO_SYSTEM_PROMPT,
    "PSO": _PSO_SYSTEM_PROMPT,
}


async def generate_outcomes_with_ai(
    *,
    kind: Literal["PEO", "PO", "PSO"],
    program_name: str,
    level: str,
    degree: str | None,
    department_name: str,
    stream: str | None,
    college_name: str | None,
    college_vision: str | None,
    college_mission: str | None,
    department_vision: str | None,
    department_mission: str | None,
    program_vision: str | None,
    program_mission: str | None,
    guidance: str | None = None,
) -> tuple[list[GeneratedOutcomeItem], str]:
    """Use configured LLM provider to draft institution- and department-specific PEOs, POs, or PSOs."""
    client = get_llm_client()
    system_prompt = _SYSTEM_PROMPTS[kind]

    context_lines = [
        f"Outcome Type to Generate: {kind}",
        f"Institution Name: {college_name or 'College'}",
        f"Department: {department_name}",
        f"Program: {program_name} (Level: {level}, Degree: {degree or level}, Stream: {stream or 'General'})",
        f"Institution Vision: {college_vision or 'Not provided'}",
        f"Institution Mission:\n{college_mission or 'Not provided'}",
        f"Department Vision: {department_vision or 'Not provided'}",
        f"Department Mission:\n{department_mission or 'Not provided'}",
    ]
    if program_vision or program_mission:
        context_lines.append(f"Program Vision: {program_vision or 'Not provided'}")
        context_lines.append(f"Program Mission:\n{program_mission or 'Not provided'}")
    if guidance and guidance.strip():
        context_lines.append(f"Additional Focus / Instructions from IQAC/HOD:\n{guidance.strip()}")

    user_prompt = "\n\n".join(context_lines)
    content, provider = await client.complete_json_raw(system_prompt, user_prompt)
    try:
        data = json.loads(_clean_json(content))
        parsed = _GeneratedOutcomeList.model_validate(data)
        return parsed.items, provider
    except NoProviderAvailable:
        raise
    except Exception as exc:
        logger.warning("Failed to parse AI %s JSON response: %s", kind, exc)
        raise RuntimeError(f"AI returned invalid {kind} format: {exc}") from exc


class _POPEOAlignItem(BaseModel):
    po_code: str
    peo_codes: list[str]


class _POPEOAlignList(BaseModel):
    alignments: list[_POPEOAlignItem]


_PO_PEO_ALIGN_PROMPT = """You are an Outcome-Based Education (OBE) & NBA/NAAC curriculum accreditation expert.
Map each Programme Outcome (PO) to the 1 to 3 Programme Educational Objectives (PEOs) it most strongly supports 3–5 years after graduation.
Rules:
- Only use exact PO codes and PEO codes given in the prompt.
- Every PO should map to at least one meaningful PEO based on semantic alignment between graduate skills and career objectives.
- Output strictly JSON: {"alignments": [{"po_code": "PO1", "peo_codes": ["PEO1", "PEO2"]}, ...]}"""


async def align_po_peo_with_ai(
    *,
    program_name: str,
    level: str,
    pos: list[dict[str, str]],
    peos: list[dict[str, str]],
) -> tuple[dict[str, list[str]], str]:
    """Use configured LLM to semantically align POs to PEOs for any stream or custom outcomes."""
    client = get_llm_client()
    po_block = "\n".join(f"- {p['code']}: {p['statement']}" for p in pos)
    peo_block = "\n".join(f"- {p['code']}: {p['statement']}" for p in peos)
    user_prompt = (
        f"Program: {program_name} ({level})\n\n"
        f"Programme Outcomes (POs):\n{po_block}\n\n"
        f"Programme Educational Objectives (PEOs):\n{peo_block}"
    )
    content, provider = await client.complete_json_raw(_PO_PEO_ALIGN_PROMPT, user_prompt)
    try:
        data = json.loads(_clean_json(content))
        parsed = _POPEOAlignList.model_validate(data)
        mapped: dict[str, list[str]] = {}
        for row in parsed.alignments:
            mapped[row.po_code.strip().upper()] = [c.strip().upper() for c in row.peo_codes if c.strip()]
        return mapped, provider
    except NoProviderAvailable:
        raise
    except Exception as exc:
        logger.warning("Failed to parse AI PO-PEO alignment JSON: %s", exc)
        raise RuntimeError(f"AI returned invalid PO-PEO alignment format: {exc}") from exc

