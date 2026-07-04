from pydantic import BaseModel, ConfigDict, Field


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
