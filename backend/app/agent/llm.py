import logging
from dataclasses import dataclass

import httpx
from pydantic import BaseModel, ValidationError

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)


class CQIDraft(BaseModel):
    diagnosis: str
    action: str


class NoProviderAvailable(RuntimeError):
    """No LLM provider produced a usable response (no key configured, or all failed)."""


@dataclass(frozen=True)
class _Provider:
    name: str
    base_url: str
    api_key: str
    model: str
    is_azure: bool = False


def _providers(settings: Settings) -> list[_Provider]:
    catalog: dict[str, tuple[str | None, str, str]] = {
        "groq": (settings.groq_api_key, settings.groq_base_url, settings.groq_model),
        "nvidia": (settings.nvidia_api_key, settings.nvidia_base_url, settings.nvidia_model),
        "openrouter": (settings.openrouter_api_key, settings.openrouter_base_url,
                       settings.openrouter_model),
    }
    out: list[_Provider] = []
    for name in (p.strip() for p in settings.llm_provider_order.split(",")):
        if name == "azure" and settings.azure_openai_api_key and settings.azure_openai_endpoint:
            url = f"{settings.azure_openai_endpoint.rstrip('/')}/openai/deployments/{settings.azure_deployment}/chat/completions?api-version={settings.azure_openai_api_version}"
            out.append(_Provider(name="azure", base_url=url, api_key=settings.azure_openai_api_key, model=settings.azure_deployment or "", is_azure=True))
            continue
            
        entry = catalog.get(name)
        if entry is None:
            continue
        key, base, model = entry
        if key:
            out.append(_Provider(name=name, base_url=f"{base}/chat/completions", api_key=key, model=model))
    return out


class LLMClient:
    def __init__(self, settings: Settings,
                 transport: httpx.AsyncBaseTransport | None = None) -> None:
        self._providers = _providers(settings)
        self._timeout = settings.llm_timeout
        self._transport = transport

    async def complete_structured(self, system: str, user: str) -> tuple[CQIDraft, str]:
        if not self._providers:
            raise NoProviderAvailable("No LLM provider API key configured")
        async with httpx.AsyncClient(transport=self._transport,
                                     timeout=self._timeout) as http:
            for p in self._providers:
                try:
                    headers = {"api-key": p.api_key} if p.is_azure else {"Authorization": f"Bearer {p.api_key}"}
                    resp = await http.post(
                        p.base_url,
                        headers=headers,
                        json={
                            "model": p.model,
                            "messages": [
                                {"role": "system", "content": system},
                                {"role": "user", "content": user},
                            ],
                            "response_format": {"type": "json_object"},
                            "temperature": 0.2,
                        },
                    )
                    resp.raise_for_status()
                    content = resp.json()["choices"][0]["message"]["content"]
                    draft = CQIDraft.model_validate_json(content)
                    logger.info("cqi_draft_generated", extra={"provider": p.name})
                    return draft, p.name
                except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError,
                        ValidationError) as exc:
                    logger.warning("llm_provider_failed",
                                   extra={"provider": p.name, "error": str(exc)})
                    continue
        raise NoProviderAvailable("All configured LLM providers failed")

    async def complete_json_raw(self, system: str, user: str) -> tuple[str, str]:
        if not self._providers:
            raise NoProviderAvailable("No LLM provider API key configured")
        async with httpx.AsyncClient(transport=self._transport,
                                     timeout=self._timeout) as http:
            for p in self._providers:
                try:
                    headers = {"api-key": p.api_key} if p.is_azure else {"Authorization": f"Bearer {p.api_key}"}
                    resp = await http.post(
                        p.base_url,
                        headers=headers,
                        json={
                            "model": p.model,
                            "messages": [
                                {"role": "system", "content": system},
                                {"role": "user", "content": user},
                            ],
                            "response_format": {"type": "json_object"},
                            "temperature": 0.2,
                        },
                    )
                    resp.raise_for_status()
                    content = resp.json()["choices"][0]["message"]["content"]
                    return content, p.name
                except Exception as exc:
                    logger.warning("llm_provider_failed",
                                   extra={"provider": p.name, "error": str(exc)})
                    continue
        raise NoProviderAvailable("All configured LLM providers failed")



def get_llm_client() -> LLMClient:
    return LLMClient(get_settings())
