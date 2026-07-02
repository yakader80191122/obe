from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://obe:obe@localhost:5434/obe"
    session_secret: str = "change-me-in-prod"
    super_admin_email: str = "admin@obe.local"
    super_admin_password: str = "change-me"


@lru_cache
def get_settings() -> Settings:
    return Settings()
