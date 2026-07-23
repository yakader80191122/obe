from pydantic import BaseModel, ConfigDict, EmailStr

from app.enums import Role


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    role: Role
    college_id: int | None
    college_name: str | None = None
    college_code: str | None = None
