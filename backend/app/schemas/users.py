from datetime import date

from pydantic import BaseModel, ConfigDict, EmailStr

from app.enums import Role


class CollegeAdminIn(BaseModel):
    email: EmailStr
    password: str


class UserCreateIn(BaseModel):
    email: EmailStr
    password: str
    role: Role = Role.FACULTY
    custom_role_id: int | None = None
    department_id: int | None = None
    linked_student_id: int | None = None
    full_name: str | None = None
    phone: str | None = None
    employee_code: str | None = None
    designation: str | None = None
    highest_qualification: str | None = None
    specialization: str | None = None
    experience_years: float | None = None
    date_of_joining: date | None = None
    phd_awarded: bool = False
    net_set_qualified: bool = False
    bed_ctet_qualified: bool = False
    sync_to_hr: bool = False


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    role: Role
    college_id: int | None
    is_active: bool
    college_name: str | None = None
    college_code: str | None = None
    college_logo_url: str | None = None
    college_primary_color: str | None = None
    college_vision: str | None = None
    college_mission: str | None = None
    custom_role_id: int | None = None
    custom_role_name: str | None = None
    custom_role_code: str | None = None
    portal_scope: str | None = None
    department_id: int | None = None
    department_name: str | None = None
    linked_student_id: int | None = None
    full_name: str | None = None
    phone: str | None = None
    employee_code: str | None = None
    designation: str | None = None
    highest_qualification: str | None = None
    specialization: str | None = None
    experience_years: float | None = None
    date_of_joining: date | None = None
    phd_awarded: bool = False
    net_set_qualified: bool = False
    bed_ctet_qualified: bool = False


class UserPatchIn(BaseModel):
    is_active: bool | None = None
    password: str | None = None
    role: Role | None = None
    custom_role_id: int | None = None
    clear_custom_role: bool = False
    department_id: int | None = None
    linked_student_id: int | None = None
    full_name: str | None = None
    phone: str | None = None
    employee_code: str | None = None
    designation: str | None = None
    highest_qualification: str | None = None
    specialization: str | None = None
    experience_years: float | None = None
    date_of_joining: date | None = None
    phd_awarded: bool | None = None
    net_set_qualified: bool | None = None
    bed_ctet_qualified: bool | None = None
