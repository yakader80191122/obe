import json
import logging
from typing import List

from app.agent.llm import get_llm_client
from app.schemas.mappings import MappingSuggestionResponse

logger = logging.getLogger(__name__)

MAPPING_SYSTEM_PROMPT = """You are an academic expert in Outcome-Based Education (OBE).
Your task is to analyze Course Outcomes (COs) and suggest correlations with Program Outcomes (POs) and Program Specific Outcomes (PSOs).
For each CO, suggest which POs and PSOs it maps to, using weights: 1 (Low), 2 (Medium), 3 (High).
Only suggest a mapping if there is a meaningful correlation (you do not need to map every CO to every PO).
Also provide a 1-2 sentence justification for why a particular CO strongly maps to a specific PO or PSO.
Output must be a JSON object with 'co_po_mappings' and 'co_pso_mappings'.
Each mapping must contain:
- 'co_id': the integer ID of the CO
- 'target_id': the integer ID of the PO or PSO
- 'weight': integer (1, 2, or 3)
- 'justification': string explaining the mapping
"""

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

async def suggest_mappings(cos: list[dict], pos: list[dict], psos: list[dict]) -> MappingSuggestionResponse:
    client = get_llm_client()
    
    user_prompt = "Course Outcomes:\n"
    for co in cos:
        user_prompt += f"ID: {co['id']}, Code: {co['code']}, Statement: {co['statement']}\n"
    
    user_prompt += "\nProgram Outcomes:\n"
    for po in pos:
        user_prompt += f"ID: {po['id']}, Code: {po['code']}, Statement: {po['statement']}\n"
        
    user_prompt += "\nProgram Specific Outcomes:\n"
    for pso in psos:
        user_prompt += f"ID: {pso['id']}, Code: {pso['code']}, Statement: {pso['statement']}\n"

    try:
        content, provider = await client.complete_json_raw(MAPPING_SYSTEM_PROMPT, user_prompt)
        clean = _clean_json(content)
        data = json.loads(clean)
        parsed = MappingSuggestionResponse.model_validate(data)
        return parsed
    except Exception as e:
        logger.error(f"Failed to suggest mappings: {e}")
        raise RuntimeError("Failed to suggest mappings") from e
