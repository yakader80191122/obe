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
    rubric_id: int | None = None
    duration: str | None = None
    instructions: str | None = None


class AssessmentUpdate(BaseModel):
    name: str | None = None
    term: str | None = None
    duration: str | None = None
    instructions: str | None = None


class AssessmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    course_id: int
    kind: AssessmentKind
    name: str
    term: str
    rubric_id: int | None = None
    duration: str | None = None
    instructions: str | None = None


class QuestionIn(BaseModel):
    co_id: int
    number: str
    max_marks: float
    bloom: Bloom
    text: str | None = None
    section: str | None = None
    choice_group: str | None = None
    unit: str | None = None


class QuestionBatchIn(BaseModel):
    id: int | None = None
    co_id: int
    number: str
    max_marks: float
    bloom: Bloom
    text: str | None = None
    section: str | None = None
    choice_group: str | None = None
    unit: str | None = None


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    assessment_id: int
    co_id: int
    number: str
    max_marks: float
    bloom: Bloom
    text: str | None = None
    section: str | None = None
    choice_group: str | None = None
    unit: str | None = None


class RubricCriterionIn(BaseModel):
    name: str
    description: str | None = None
    max_marks: float
    co_id: int
    bloom: Bloom


class RubricCriterionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    rubric_id: int
    co_id: int
    name: str
    description: str | None = None
    max_marks: float
    bloom: Bloom


class RubricIn(BaseModel):
    name: str
    description: str | None = None
    criteria: list[RubricCriterionIn]


class RubricOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    description: str | None = None
    criteria: list[RubricCriterionOut] = []
