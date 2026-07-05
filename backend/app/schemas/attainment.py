from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.enums import AttainmentMethod


class AttainmentConfigIn(BaseModel):
    target_pct: float = Field(default=60.0, ge=0, le=100)
    method: AttainmentMethod = AttainmentMethod.BAND
    l1_min: float = Field(default=50.0, ge=0, le=100)
    l2_min: float = Field(default=60.0, ge=0, le=100)
    l3_min: float = Field(default=70.0, ge=0, le=100)
    internal_weight: float = Field(default=0.2, ge=0)
    external_weight: float = Field(default=0.8, ge=0)
    direct_weight: float = Field(default=1.0, ge=0)
    indirect_weight: float = Field(default=0.0, ge=0)
    target_level: float = Field(default=2.0, ge=0, le=3)

    @model_validator(mode="after")
    def _bands_ordered(self):
        if not (self.l1_min <= self.l2_min <= self.l3_min):
            raise ValueError("band thresholds must satisfy l1_min <= l2_min <= l3_min")
        return self


class AttainmentConfigOut(AttainmentConfigIn):
    model_config = ConfigDict(from_attributes=True)
    regulation_id: int


class COAttainmentOut(BaseModel):
    co_id: int
    code: str
    level: float | None
    internal_level: float | None
    external_level: float | None
    internal_pct: float | None
    external_pct: float | None
    students_internal: int
    students_external: int


class POAttainmentRow(BaseModel):
    id: int
    code: str
    level: float | None


class POAttainmentOut(BaseModel):
    pos: list[POAttainmentRow]
    psos: list[POAttainmentRow]
