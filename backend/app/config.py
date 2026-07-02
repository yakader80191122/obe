from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://obe:obe@localhost:5434/obe"
    session_secret: str = "change-me-in-prod"
    super_admin_email: str = "admin@obe.io"
    super_admin_password: str = "change-me"
    environment: str = "dev"

    @property
    def is_dev(self) -> bool:
        return self.environment.lower() in {"dev", "development", "test", "local"}


@lru_cache
def get_settings() -> Settings:
    return Settings()


def assert_secure_config(settings: Settings) -> None:
    """Fail fast on boot if production is running with default secrets."""
    if not settings.is_dev and (
        settings.session_secret == "change-me-in-prod"
        or settings.super_admin_password == "change-me"
    ):
        raise RuntimeError(
            "Refusing to start: default session_secret/super_admin_password "
            "detected outside of dev/test environment. Set SESSION_SECRET and "
            "SUPER_ADMIN_PASSWORD env vars."
        )
