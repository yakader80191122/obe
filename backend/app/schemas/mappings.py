from pydantic import BaseModel, ConfigDict, Field, model_validator
from typing import Any


class COPOMapIn(BaseModel):
    co_id: int
    po_id: int
    weight: int = Field(ge=1, le=3)


class COPOMapOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    co_id: int
    po_id: int
    weight: int


class COPSOMapIn(BaseModel):
    co_id: int
    pso_id: int
    weight: int = Field(ge=1, le=3)


class COPSOMapOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    co_id: int
    pso_id: int
    weight: int


class SuggestedMapping(BaseModel):
    co_id: int
    target_id: int
    weight: int = Field(ge=1, le=3)
    justification: str

    @model_validator(mode="before")
    @classmethod
    def _normalize(cls, data: Any) -> Any:
        if isinstance(data, dict):
            # Target ID fallback
            if "target_id" not in data:
                if "po_id" in data:
                    data["target_id"] = data["po_id"]
                elif "pso_id" in data:
                    data["target_id"] = data["pso_id"]
                elif "po_code" in data:
                    data["target_id"] = data["po_code"]
                elif "pso_code" in data:
                    data["target_id"] = data["pso_code"]

            # Weight normalization & clamping
            w = data.get("weight", 2)
            try:
                data["weight"] = max(1, min(3, int(w)))
            except (ValueError, TypeError):
                data["weight"] = 2

            # Justification fallback
            if not data.get("justification"):
                data["justification"] = "Demonstrates meaningful alignment with outcome criteria."
        return data


class MappingSuggestionResponse(BaseModel):
    co_po_mappings: list[SuggestedMapping]
    co_pso_mappings: list[SuggestedMapping]
