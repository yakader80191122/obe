from pydantic import BaseModel


class CourseAssignmentIn(BaseModel):
    user_id: int


class CourseAssignmentOut(BaseModel):
    id: int
    user_id: int
    email: str
