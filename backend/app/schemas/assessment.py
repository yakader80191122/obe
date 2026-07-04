from pydantic import BaseModel, ConfigDict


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
