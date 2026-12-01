import json
import logging
from pydantic import BaseModel
from typing import List

from app.agent.llm import get_llm_client
from app.schemas.courses import CODraft
from app.enums import Bloom

logger = logging.getLogger(__name__)

class CODraftList(BaseModel):
    drafts: List[CODraft]

GENERATE_SYSTEM_PROMPT = """You are an academic expert in Outcome-Based Education (OBE).
Your task is to analyze a given syllabus or topic list and generate 4 to 6 precise, measurable Course Outcomes (COs).
Each CO should follow Bloom's Taxonomy. Use active verbs (e.g., 'Analyze', 'Design', 'Apply', 'Evaluate').
Do not use vague verbs like 'Understand', 'Learn', or 'Know'.
For each CO, assign a Bloom's Taxonomy level (k1 to k6) and provide a short justification.
If Program Outcomes (POs) are provided, also generate a 'po_mappings' array for each CO. The po_mappings should be a list of objects, each containing a 'po_code' (e.g., 'PO1') and a 'weight' integer. The weight must be 1 (Low), 2 (Medium), or 3 (High).
Output must be a JSON object with a 'drafts' key containing a list of CO objects.
Each CO object must have: 'code' (e.g., 'CO1'), 'statement' (the outcome text), 'bloom' (one of: k1, k2, k3, k4, k5, k6), 'justification' (why this outcome fits), and optionally 'po_mappings'."""

REFINE_SYSTEM_PROMPT = """You are an academic expert in Outcome-Based Education (OBE).
Your task is to refine a given list of poorly written Course Outcomes (COs).
Make them precise and measurable according to Bloom's Taxonomy. Use active verbs.
Output must be a JSON object with a 'drafts' key containing a list of CO objects.
Each CO object must have: 'code' (preserve the original if possible, e.g., 'CO1', or generate one), 'statement' (the refined outcome text), 'bloom' (the appropriate level: k1, k2, k3, k4, k5, k6), and 'justification' (explain what was wrong with the original and why it was changed)."""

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

async def generate_cos(syllabus: str, pos_text: str = "") -> list[CODraft]:
    client = get_llm_client()
    user_prompt = f"Syllabus:\n{syllabus}\n\n{pos_text}" if pos_text else syllabus
    try:
        content, provider = await client.complete_json_raw(GENERATE_SYSTEM_PROMPT, user_prompt)
        clean = _clean_json(content)
        data = json.loads(clean)
        if isinstance(data, list):
            data = {"drafts": data}
        parsed = CODraftList.model_validate(data)
        return parsed.drafts
    except Exception as e:
        logger.error(f"Failed to generate COs: {e}")
        raise RuntimeError("Failed to generate Course Outcomes") from e

async def refine_cos(statements: list[str]) -> list[CODraft]:
    client = get_llm_client()
    user_prompt = "Refine these statements:\n" + "\n".join(f"- {s}" for s in statements)
    try:
        content, provider = await client.complete_json_raw(REFINE_SYSTEM_PROMPT, user_prompt)
        clean = _clean_json(content)
        data = json.loads(clean)
        if isinstance(data, list):
            data = {"drafts": data}
        parsed = CODraftList.model_validate(data)
        return parsed.drafts
    except Exception as e:
        logger.error(f"Failed to refine COs: {e}")
        raise RuntimeError("Failed to refine Course Outcomes") from e
