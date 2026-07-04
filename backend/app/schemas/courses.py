from pydantic import BaseModel, ConfigDict

from app.enums import Bloom, CoursePart


class CourseIn(BaseModel):
    code: str
    title: str
    credits: int
    part: CoursePart
    semester: int


class CourseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    code: str
    title: str
    credits: int
    part: CoursePart
    semester: int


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
