from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = (
        "postgresql+asyncpg://neondb_owner:npg_Wi7NuLAqIkj0@"
        "ep-lucky-bread-aunbeo5n-pooler.c-10.us-east-1.aws.neon.tech/neondb"
    )
    session_secret: str = "change-me-in-prod"
    super_admin_email: str = "superadmin@obe.com"
    super_admin_password: str = "superadmin"
    environment: str = "dev"

    groq_api_key: str | None = None
    nvidia_api_key: str | None = None
    openrouter_api_key: str | None = None
    azure_openai_api_key: str | None = None
    azure_openai_endpoint: str | None = None
    azure_deployment: str | None = None
    azure_openai_api_version: str | None = None
    
    groq_base_url: str = "https://api.groq.com/openai/v1"
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    groq_model: str = "llama-3.3-70b-versatile"
    nvidia_model: str = "meta/llama-3.3-70b-instruct"
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct"
    llm_provider_order: str = "azure,groq,nvidia,openrouter"
    llm_timeout: float = 30.0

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
