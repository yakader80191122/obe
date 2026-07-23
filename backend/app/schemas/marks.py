from pydantic import BaseModel, ConfigDict, Field
from app.enums import Bloom


class MarkIn(BaseModel):
    question_id: int
    student_id: int
    marks: float = Field(ge=0)


class MarksBulkIn(BaseModel):
    items: list[MarkIn]


class MarksBulkResult(BaseModel):
    upserted: int


class QuestionCell(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    number: str
    max_marks: float
    co_id: int
    bloom: Bloom


class StudentCell(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    roll_no: str
    name: str


class MarkCell(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    question_id: int
    student_id: int
    marks: float


class MarkGridOut(BaseModel):
    questions: list[QuestionCell]
    students: list[StudentCell]
    marks: list[MarkCell]


class MarksImportResult(BaseModel):
    upserted: int
    errors: list[str]
