from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.enums import AttainmentMethod


class AttainmentConfigIn(BaseModel):
    target_pct: float = Field(default=60.0, ge=0, le=100)
    method: AttainmentMethod = AttainmentMethod.BAND
    direct_scale: Literal["discrete", "continuous"] = "discrete"
    l1_min: float = Field(default=50.0, ge=0, le=100)
    l2_min: float = Field(default=60.0, ge=0, le=100)
    l3_min: float = Field(default=70.0, ge=0, le=100)
    internal_weight: float = Field(default=0.2, ge=0)
    external_weight: float = Field(default=0.8, ge=0)
    direct_weight: float = Field(default=1.0, ge=0)
    indirect_weight: float = Field(default=0.0, ge=0)
    target_level: float = Field(default=2.0, ge=0, le=3)
    po_formula: Literal["weighted_avg", "nba_scaled", "simple_avg", "credit_weighted"] = "weighted_avg"
    po_direct_weight: float = Field(default=0.8, ge=0)
    po_indirect_weight: float = Field(default=0.2, ge=0)
    indirect_method: Literal["band_mean", "linear_mean", "threshold_pct_band"] = "band_mean"
    indirect_likert_max: int = Field(default=5, ge=2, le=10)
    indirect_min_rating: int = Field(default=4, ge=1, le=10)

    @model_validator(mode="after")
    def _bands_ordered(self):
        if not (self.l1_min <= self.l2_min <= self.l3_min):
            raise ValueError("band thresholds must satisfy l1_min <= l2_min <= l3_min")
        if self.indirect_min_rating > self.indirect_likert_max:
            raise ValueError("indirect_min_rating cannot exceed indirect_likert_max")
        if self.internal_weight + self.external_weight <= 0:
            raise ValueError("internal_weight + external_weight must be positive")
        if self.po_direct_weight + self.po_indirect_weight <= 0:
            raise ValueError("po_direct_weight + po_indirect_weight must be positive")
        return self


class AttainmentConfigOut(AttainmentConfigIn):
    model_config = ConfigDict(from_attributes=True)
    regulation_id: int | None = None
    config_source: Literal["regulation_override", "college_default", "system_default"] = "system_default"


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


class PEOAttainmentRow(BaseModel):
    peo_id: int
    code: str
    statement: str
    direct_level: float | None = None
    indirect_level: float | None = None
    combined_level: float | None = None
    response_count: int = 0


class PEOAttainmentOut(BaseModel):
    peos: list[PEOAttainmentRow]
    direct_weight: float = 0.8
    indirect_weight: float = 0.2


class SnapshotCreateIn(BaseModel):
    academic_year: str = Field(min_length=4, max_length=50)


class SnapshotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    regulation_id: int
    academic_year: str
    entity_type: str
    target_level: float
    attained_level: float
    direct_level: float | None = None
    indirect_level: float | None = None
    details: dict | None = None


class YoYTrendPoint(BaseModel):
    academic_year: str
    target_level: float
    attained_level: float
    entity_type: str
    entity_code: str | None = None


class YoYTrendOut(BaseModel):
    regulation_id: int
    trends: list[YoYTrendPoint]

