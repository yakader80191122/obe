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
