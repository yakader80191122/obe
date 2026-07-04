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
