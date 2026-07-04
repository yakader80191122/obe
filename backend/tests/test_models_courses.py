from app.enums import Bloom, CoursePart
from app.models import CO, COPOMap, COPSOMap, Course


def test_bloom_has_k1_to_k6():
    assert [b.value for b in Bloom] == ["k1", "k2", "k3", "k4", "k5", "k6"]


def test_course_part_has_five_parts():
    assert len(list(CoursePart)) == 5


def test_course_level_models_are_tenant_scoped():
    for model in (Course, CO, COPOMap, COPSOMap):
        assert "tenant_id" in model.__table__.columns


def test_weight_check_constraint_present():
    checks = [c for c in COPOMap.__table__.constraints
              if c.__class__.__name__ == "CheckConstraint"]
    assert any("weight" in str(c.sqltext) for c in checks)
