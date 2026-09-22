from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class CurriculumRevisionCreate(BaseModel):
    course_id: int | None = None
    cqi_action_id: int | None = None
    meeting_no: str = Field(min_length=1, max_length=50)
    meeting_date: str = Field(min_length=4, max_length=20)
    agenda_item: str = Field(min_length=1, max_length=255)
    revision_type: str = Field(default="Syllabus Content Addition", max_length=50)
    recommendation: str = Field(min_length=1)
    action_taken: str = Field(min_length=1)
    effective_term: str = Field(min_length=1, max_length=20)
    status: str = Field(default="PROPOSED", max_length=30)


class CurriculumRevisionUpdate(BaseModel):
    meeting_no: str | None = None
    meeting_date: str | None = None
    agenda_item: str | None = None
    revision_type: str | None = None
    recommendation: str | None = None
    action_taken: str | None = None
    effective_term: str | None = None
    status: str | None = None


class EscalateCQIToBoSIn(BaseModel):
    meeting_no: str = Field(min_length=1, max_length=50)
    meeting_date: str = Field(min_length=4, max_length=20)
    agenda_item: str | None = None
    revision_type: str = Field(default="Syllabus Content Addition", max_length=50)
    recommendation: str | None = None
    action_taken: str | None = None
    effective_term: str = Field(min_length=1, max_length=20)


class CurriculumRevisionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    regulation_id: int
    course_id: int | None = None
    course_code: str | None = None
    course_title: str | None = None
    cqi_action_id: int | None = None
    cqi_target_code: str | None = None
    cqi_gap_observed: float | None = None
    cqi_gap_target: float | None = None
    meeting_no: str
    meeting_date: str
    agenda_item: str
    revision_type: str
    recommendation: str
    action_taken: str
    effective_term: str
    status: str
    created_by: int | None = None
    created_at: datetime | None = None
