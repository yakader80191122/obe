from pydantic import BaseModel, ConfigDict

from app.enums import Bloom, CoursePart


class CourseIn(BaseModel):
    code: str
    title: str
    credits: int
    part: CoursePart
    semester: int
    syllabus: str | None = None


class CourseUpdateIn(BaseModel):
    title: str | None = None
    credits: int | None = None
    part: CoursePart | None = None
    semester: int | None = None
    syllabus: str | None = None


class CourseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    code: str
    title: str
    credits: int
    part: CoursePart
    semester: int
    syllabus: str | None = None


class COIn(BaseModel):
    code: str
    statement: str
    bloom: Bloom


class COOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    course_id: int
    code: str
    statement: str
    bloom: Bloom


class LoadCOTemplateIn(BaseModel):
    domain: str | None = None


class POMappingDraft(BaseModel):
    po_code: str
    weight: int


class CODraft(BaseModel):
    code: str
    statement: str
    bloom: Bloom
    justification: str
    po_mappings: list[POMappingDraft] = []


class COGenerateRequest(BaseModel):
    syllabus: str


class CORefineRequest(BaseModel):
    statements: list[str]


class CourseNoteIn(BaseModel):
    term: str
    note_type: str
    content: str


class CourseNoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    course_id: int
    term: str
    author_id: int
    author_email: str | None = None
    note_type: str
    content: str

