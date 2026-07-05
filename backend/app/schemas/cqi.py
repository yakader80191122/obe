from pydantic import BaseModel, ConfigDict, Field

from app.enums import CQIStatus, CQITargetKind


class CQIRunIn(BaseModel):
    term: str = Field(min_length=1, max_length=20)


class CQIActionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    term: str
    target_kind: CQITargetKind
    target_id: int
    target_code: str
    course_id: int | None
    observed_level: float
    target_level: float
    diagnosis: str
    action: str
    status: CQIStatus
    provider: str | None
    approved_by: int | None


class CQIActionPatch(BaseModel):
    diagnosis: str | None = None
    action: str | None = None
    status: CQIStatus | None = None
