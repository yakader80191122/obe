from typing import Any
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.enums import Role


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=12, max_length=256)
    new_password: str = Field(min_length=6, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    role: Role
    college_id: int | None
    college_name: str | None = None
    college_code: str | None = None
    college_logo_url: str | None = None
    college_primary_color: str | None = None
    college_vision: str | None = None
    college_mission: str | None = None
    institution_config: dict[str, Any] | None = None
    custom_role: dict[str, Any] | None = None
    portal_scope: str | None = None
    effective_role_label: str | None = None
    permissions: list[str] | None = None
    linked_student_id: int | None = None
    linked_department_id: int | None = None
    access_token: str | None = None

