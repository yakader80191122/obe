from pydantic import BaseModel, ConfigDict


class _StatementIn(BaseModel):
    code: str
    statement: str


class _StatementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    code: str
    statement: str


class PEOIn(_StatementIn): ...
class PEOOut(_StatementOut): ...
class PEOUpdateIn(BaseModel):
    code: str | None = None
    statement: str | None = None


class POIn(_StatementIn): ...
class POOut(_StatementOut): ...
class POUpdateIn(BaseModel):
    code: str | None = None
    statement: str | None = None


class PSOIn(_StatementIn): ...
class PSOOut(_StatementOut): ...
class PSOUpdateIn(BaseModel):
    code: str | None = None
    statement: str | None = None


class POPEOMapIn(BaseModel):
    po_id: int
    peo_id: int


class POPEOMapOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    po_id: int
    peo_id: int


class PEOMissionMapIn(BaseModel):
    peo_id: int
    mission_code: str  # e.g., "M1", "M2"
    weight: int = 3    # 1 = Low, 2 = Medium, 3 = High
    rationale: str | None = None


class PEOMissionMapOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    peo_id: int
    mission_code: str
    weight: int
    rationale: str | None = None


class MissionStatementItem(BaseModel):
    code: str
    statement: str


class RegulationMissionsOut(BaseModel):
    regulation_id: int
    program_id: int
    program_name: str
    level: str
    department_id: int
    department_name: str
    college_mission: str | None = None
    department_mission: str | None = None
    program_mission: str | None = None
    parsed_statements: list[MissionStatementItem] = []


class LoadPEOTemplateIn(BaseModel):
    level: str | None = None
    stream: str | None = None


class LoadPOTemplateIn(BaseModel):
    level: str | None = None
    stream: str | None = None


class LoadPSOTemplateIn(BaseModel):
    level: str | None = None
    stream: str | None = None


class GenerateOutcomesAIIn(BaseModel):
    stream: str | None = None
    guidance: str | None = None


class OutcomeAIDraftOut(BaseModel):
    code: str
    statement: str
    rationale: str | None = None


class OutcomeAIGenerateOut(BaseModel):
    provider: str
    items: list[OutcomeAIDraftOut]


class GapAnalysisRequest(BaseModel):
    pass

class GapAnalysisResponse(BaseModel):
    analysis: str


