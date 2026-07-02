from app.enums import Role
from app.models import College, Department, Program, Regulation, User


def test_tenant_models_have_tenant_id():
    for model in (Department, Program, Regulation):
        assert "tenant_id" in model.__table__.columns

def test_college_is_not_tenant_scoped():
    assert "tenant_id" not in College.__table__.columns

def test_user_role_enum():
    assert Role.SUPER_ADMIN.value == "super_admin"
    assert "college_id" in User.__table__.columns
