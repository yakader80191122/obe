import pytest

from app.config import Settings, assert_secure_config


def test_default_secrets_in_production_raises():
    settings = Settings(environment="production", session_secret="change-me-in-prod")
    with pytest.raises(RuntimeError):
        assert_secure_config(settings)


def test_dev_defaults_do_not_raise():
    settings = Settings(environment="dev")
    assert_secure_config(settings)


def test_production_with_non_default_secrets_does_not_raise():
    settings = Settings(
        environment="production",
        session_secret="a-real-secret",
        super_admin_password="a-real-password",
    )
    assert_secure_config(settings)


def test_cors_origins_default_and_override():
    s_default = Settings(environment="dev")
    assert "http://localhost:3000" in s_default.cors_origins
    s_prod = Settings(
        environment="production",
        session_secret="prod-secret",
        super_admin_password="prod-password",
        cors_origins="https://erp.college.edu, https://portal.college.edu",
    )
    assert [o.strip() for o in s_prod.cors_origins.split(",")] == [
        "https://erp.college.edu",
        "https://portal.college.edu",
    ]


def test_production_cors_and_cookie_defaults():
    s_dev = Settings(environment="dev")
    assert s_dev.effective_cookie_samesite == "lax"
    assert s_dev.effective_cookie_secure is False

    s_prod = Settings(
        environment="production",
        session_secret="prod-secret",
        super_admin_password="prod-password",
        cors_origins="https://erp.college.edu/",
        frontend_url="https://app.campuspulse.in/",
    )
    assert s_prod.effective_cookie_samesite == "none"
    assert s_prod.effective_cookie_secure is True
    assert s_prod.effective_cors_origins == [
        "https://erp.college.edu",
        "https://app.campuspulse.in",
    ]
