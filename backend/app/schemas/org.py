from typing import Any
from pydantic import BaseModel, ConfigDict


class InstitutionConfigUpdateIn(BaseModel):
    institution_type: str | None = None
    apply_preset_defaults: bool = False
    terminology: dict[str, str] | None = None
    enabled_modules: dict[str, bool] | None = None
    student_custom_fields: list[dict[str, Any]] | None = None
    portal_settings: dict[str, Any] | None = None


class CollegeIn(BaseModel):
    name: str
    code: str
    logo_url: str | None = None
    primary_color: str | None = None
    vision: str | None = None
    mission: str | None = None
    institution_type: str | None = None
    enabled_modules: dict[str, bool] | None = None
    apply_preset_defaults: bool = True
    plan: str | None = None


class CollegeUpdateIn(BaseModel):
    name: str | None = None
    code: str | None = None
    logo_url: str | None = None
    primary_color: str | None = None
    vision: str | None = None
    mission: str | None = None


class CollegeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str
    logo_url: str | None = None
    primary_color: str | None = None
    vision: str | None = None
    mission: str | None = None
    admin_email: str | None = None
    institution_type: str | None = None
    enabled_modules: dict[str, bool] | None = None
    plan_code: str | None = None
    plan_name: str | None = None
    subscription_status: str | None = None
    trial_days_left: int | None = None


class DepartmentIn(BaseModel):
    name: str
    code: str
    vision: str | None = None
    mission: str | None = None


class DepartmentUpdateIn(BaseModel):
    name: str | None = None
    code: str | None = None
    vision: str | None = None
    mission: str | None = None


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str
    vision: str | None = None
    mission: str | None = None


class ProgramIn(BaseModel):
    department_id: int
    name: str
    level: str = "UG"
    degree: str | None = None
    duration_years: int | None = None
    vision: str | None = None
    mission: str | None = None


class ProgramUpdateIn(BaseModel):
    name: str | None = None
    level: str | None = None
    degree: str | None = None
    duration_years: int | None = None
    vision: str | None = None
    mission: str | None = None


class ProgramOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    department_id: int
    name: str
    level: str = "UG"
    degree: str | None = None
    duration_years: int | None = None
    vision: str | None = None
    mission: str | None = None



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
    program_name: str | None = None
    level: str | None = None
    degree: str | None = None
