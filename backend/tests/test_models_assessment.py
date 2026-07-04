from app.enums import AssessmentKind
from app.models import Assessment, Enrollment, Mark, Question, Student


def test_assessment_kind_values():
    assert [k.value for k in AssessmentKind] == ["internal_test", "assignment", "end_sem"]


def test_assessment_models_are_tenant_scoped():
    for model in (Student, Enrollment, Assessment, Question, Mark):
        assert "tenant_id" in model.__table__.columns


def test_question_tags_co_and_bloom():
    cols = Question.__table__.columns
    assert "co_id" in cols and "bloom" in cols and "max_marks" in cols


def test_mark_links_question_and_student_uniquely():
    uniques = {
        tuple(sorted(c.name for c in con.columns))
        for con in Mark.__table__.constraints
        if con.__class__.__name__ == "UniqueConstraint"
    }
    assert ("question_id", "student_id") in uniques


def test_mark_has_nonneg_check():
    checks = [c for c in Mark.__table__.constraints
              if c.__class__.__name__ == "CheckConstraint"]
    assert any("marks" in str(c.sqltext) for c in checks)
