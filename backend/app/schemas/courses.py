from pydantic import BaseModel, ConfigDict, field_validator
from typing import Any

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

    @field_validator("weight", mode="before")
    @classmethod
    def _clean_weight(cls, v: Any) -> int:
        try:
            return max(1, min(3, int(v)))
        except (ValueError, TypeError):
            return 2


class CODraft(BaseModel):
    code: str
    statement: str
    bloom: Bloom
    justification: str = "Aligns with Bloom's taxonomy level."
    po_mappings: list[POMappingDraft] = []

    @field_validator("bloom", mode="before")
    @classmethod
    def _normalize_bloom(cls, v: Any) -> Bloom:
        if isinstance(v, Bloom):
            return v
        s = str(v).strip().lower()
        if "k1" in s or "remember" in s:
            return Bloom.K1
        if "k2" in s or "understand" in s:
            return Bloom.K2
        if "k3" in s or "apply" in s:
            return Bloom.K3
        if "k4" in s or "analy" in s:
            return Bloom.K4
        if "k5" in s or "evaluat" in s:
            return Bloom.K5
        if "k6" in s or "creat" in s or "synthes" in s:
            return Bloom.K6
        return Bloom.K3

    @field_validator("justification", mode="before")
    @classmethod
    def _clean_justification(cls, v: Any) -> str:
        s = str(v).strip() if v else ""
        return s or "Aligns with Bloom's taxonomy cognitive complexity level."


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

