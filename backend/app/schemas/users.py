from pydantic import BaseModel, ConfigDict, EmailStr

from app.enums import Role


class CollegeAdminIn(BaseModel):
    email: EmailStr
    password: str


class UserCreateIn(BaseModel):
    email: EmailStr
    password: str
    role: Role


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    role: Role
    college_id: int | None
    is_active: bool


class UserPatchIn(BaseModel):
    is_active: bool | None = None
    password: str | None = None
    role: Role | None = None
