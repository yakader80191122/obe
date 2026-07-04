from pydantic import BaseModel, ConfigDict

from app.enums import AssessmentKind, Bloom


class StudentIn(BaseModel):
    roll_no: str
    name: str


class StudentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    roll_no: str
    name: str


class EnrollmentIn(BaseModel):
    student_id: int
    term: str


class EnrollmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    student_id: int
    course_id: int
    term: str


class AssessmentIn(BaseModel):
    kind: AssessmentKind
    name: str
    term: str


class AssessmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    course_id: int
    kind: AssessmentKind
    name: str
    term: str


class QuestionIn(BaseModel):
    co_id: int
    number: str
    max_marks: float
    bloom: Bloom


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    assessment_id: int
    co_id: int
    number: str
    max_marks: float
    bloom: Bloom
