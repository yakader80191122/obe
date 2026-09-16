from pydantic import BaseModel, ConfigDict


class CollegeIn(BaseModel):
    name: str
    code: str
    logo_url: str | None = None
    primary_color: str | None = None


class CollegeUpdateIn(BaseModel):
    name: str | None = None
    code: str | None = None
    logo_url: str | None = None
    primary_color: str | None = None


class CollegeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str
    logo_url: str | None = None
    primary_color: str | None = None
    admin_email: str | None = None


class DepartmentIn(BaseModel):
    name: str
    code: str


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str


class ProgramIn(BaseModel):
    department_id: int
    name: str


class ProgramOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    department_id: int
    name: str


class RegulationIn(BaseModel):
    program_id: int
    code: str
    year: int


class RegulationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    program_id: int
    code: str
    year: int
