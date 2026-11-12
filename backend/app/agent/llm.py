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
        "openai": (settings.openai_api_key, settings.openai_base_url, settings.openai_model),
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


_GROQ_FALLBACK_MODELS = (
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
    "llama-3.3-70b-versatile",
)


class LLMClient:
    def __init__(self, settings: Settings,
                 transport: httpx.AsyncBaseTransport | None = None) -> None:
        self._providers = _providers(settings)
        self._timeout = settings.llm_timeout
        self._transport = transport

    async def _post_chat_completion(
        self,
        http: httpx.AsyncClient,
        p: _Provider,
        model: str,
        system: str,
        user: str,
    ) -> str:
        headers = {"api-key": p.api_key} if p.is_azure else {"Authorization": f"Bearer {p.api_key}"}
        resp = await http.post(
            p.base_url,
            headers=headers,
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.2,
            },
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]

    async def _run_across_providers(self, system: str, user: str, parse_structured: bool):
        if not self._providers:
            raise NoProviderAvailable("No LLM provider API key configured")
        async with httpx.AsyncClient(transport=self._transport,
                                     timeout=self._timeout) as http:
            for p in self._providers:
                candidate_models = [p.model]
                if p.name == "groq":
                    candidate_models.extend(m for m in _GROQ_FALLBACK_MODELS if m != p.model)
                for idx, model in enumerate(candidate_models):
                    try:
                        content = await self._post_chat_completion(http, p, model, system, user)
                        if parse_structured:
                            draft = CQIDraft.model_validate_json(content)
                            logger.info("cqi_draft_generated", extra={"provider": p.name, "model": model})
                            return draft, p.name
                        return content, p.name
                    except httpx.HTTPStatusError as exc:
                        # Retry Groq fallback models only on 400/404 model availability errors
                        if p.name == "groq" and exc.response.status_code in (400, 404) and idx + 1 < len(candidate_models):
                            logger.warning("groq_model_unavailable_retrying", extra={"model": model, "status": exc.response.status_code})
                            continue
                        logger.warning("llm_provider_failed", extra={"provider": p.name, "error": str(exc)})
                        break
                    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, ValidationError) as exc:
                        logger.warning("llm_provider_failed", extra={"provider": p.name, "error": str(exc)})
                        break
        raise NoProviderAvailable("All configured LLM providers failed")

    async def complete_structured(self, system: str, user: str) -> tuple[CQIDraft, str]:
        return await self._run_across_providers(system, user, parse_structured=True)

    async def complete_json_raw(self, system: str, user: str) -> tuple[str, str]:
        return await self._run_across_providers(system, user, parse_structured=False)



def get_llm_client() -> LLMClient:
    return LLMClient(get_settings())
