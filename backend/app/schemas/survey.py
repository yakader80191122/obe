from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

from app.enums import SurveyKind, SurveyStatus


class SurveyQuestionCreate(BaseModel):
    prompt: str = Field(min_length=1)
    co_id: int | None = None
    po_id: int | None = None
    pso_id: int | None = None
    order: int = 0


class SurveyQuestionOut(SurveyQuestionCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    survey_id: int


class SurveyCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    kind: SurveyKind = SurveyKind.COURSE_EXIT
    course_id: int | None = None
    program_id: int | None = None
    regulation_id: int | None = None
    questions: list[SurveyQuestionCreate] = Field(default_factory=list)


class SurveyUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    status: SurveyStatus | None = None


class SurveyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tenant_id: int
    title: str
    description: str | None = None
    kind: SurveyKind
    status: SurveyStatus
    course_id: int | None = None
    program_id: int | None = None
    regulation_id: int | None = None
    created_at: datetime
    questions: list[SurveyQuestionOut] = Field(default_factory=list)
    response_count: int = 0


class SurveyAnswerCreate(BaseModel):
    question_id: int
    score: int = Field(ge=1, le=5)


class SurveyResponseCreate(BaseModel):
    respondent_name: str | None = None
    respondent_email: str | None = None
    answers: list[SurveyAnswerCreate] = Field(min_length=1)


class SurveyAnswerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    question_id: int
    score: int


class SurveyResponseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    survey_id: int
    respondent_name: str | None = None
    respondent_email: str | None = None
    created_at: datetime
    answers: list[SurveyAnswerOut] = Field(default_factory=list)


class SurveyDispatchOut(BaseModel):
    status: str = "success"
    dispatched_count: int
    recipients: list[str] = Field(default_factory=list)



class IndirectCOAttainmentOut(BaseModel):
    co_id: int
    code: str
    direct_level: float | None = None
    indirect_level: float | None = None
    combined_level: float | None = None
    response_count: int = 0


class IndirectPOAttainmentOut(BaseModel):
    po_id: int
    code: str
    direct_level: float | None = None
    indirect_level: float | None = None
    combined_level: float | None = None
    response_count: int = 0
