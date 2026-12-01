from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_database_url(url: str) -> str:
    """Ensure asyncpg driver prefix for Postgres URLs and strip unsupported Prisma '?schema=' params."""
    raw = url.strip()
    if raw.startswith("postgres://"):
        raw = "postgresql+asyncpg://" + raw[len("postgres://"):]
    elif raw.startswith("postgresql://"):
        raw = "postgresql+asyncpg://" + raw[len("postgresql://"):]

    if raw.startswith("postgresql+asyncpg://") and "?" in raw:
        parts = urlsplit(raw)
        kept = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if k.lower() != "schema"]
        raw = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(kept), parts.fragment))
    return raw


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env", "../backend/.env"),
        extra="ignore"
    )

    database_url: str = (
        "postgresql+asyncpg://neondb_owner:npg_Wi7NuLAqIkj0@"
        "ep-lucky-bread-aunbeo5n-pooler.c-10.us-east-1.aws.neon.tech/neondb"
    )

    @field_validator("database_url", mode="before")
    @classmethod
    def _clean_db_url(cls, v: str) -> str:
        return normalize_database_url(str(v)) if v else v
    session_secret: str = "change-me-in-prod"
    super_admin_email: str = "superadmin@obe.com"
    super_admin_password: str = "superadmin"
    environment: str = "dev"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    openai_api_key: str | None = None
    groq_api_key: str | None = None
    nvidia_api_key: str | None = None
    openrouter_api_key: str | None = None
    azure_openai_api_key: str | None = None
    azure_openai_endpoint: str | None = None
    azure_deployment: str | None = None
    azure_openai_api_version: str | None = None
    
    openai_base_url: str = "https://api.openai.com/v1"
    groq_base_url: str = "https://api.groq.com/openai/v1"
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openai_model: str = "gpt-4o-mini"
    groq_model: str = "openai/gpt-oss-120b"
    nvidia_model: str = "meta/llama-3.3-70b-instruct"
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct"
    llm_provider_order: str = "azure,openai,groq,nvidia,openrouter"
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
