from pydantic import BaseModel
from app.enums import Bloom

class SmartTagQuestionOut(BaseModel):
    number: str
    text: str
    max_marks: float
    co_id: int
    co_code: str
    bloom: Bloom

class GenerateQuestionsIn(BaseModel):
    co_id: int
    bloom: Bloom
    type: str # "mcq" | "short" | "case_study"
    difficulty: str # "easy" | "medium" | "hard"
    count: int = 3

class GeneratedQuestionMCQ(BaseModel):
    options: list[str]
    correct_choice: str
    explanation: str

class GeneratedQuestionShort(BaseModel):
    model_answer: str
    grading_criteria: str

class GeneratedQuestionCaseStudy(BaseModel):
    questions: list[str]
    model_answers: list[str]

class GeneratedQuestionOut(BaseModel):
    text: str
    bloom: Bloom
    max_marks: float
    mcq: GeneratedQuestionMCQ | None = None
    short: GeneratedQuestionShort | None = None
    case_study: GeneratedQuestionCaseStudy | None = None


class SsrDraftIn(BaseModel):
    criteria: str
    academic_years: list[str]
    additional_guidance: str | None = None


class SsrDraftOut(BaseModel):
    draft: str
