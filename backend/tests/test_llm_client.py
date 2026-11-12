import httpx
import pytest

from app.agent.llm import CQIDraft, LLMClient, NoProviderAvailable
from app.config import Settings

_OK = {"choices": [{"message": {"content": '{"diagnosis": "d", "action": "a"}'}}]}


def _settings(**kw):
    base = dict(_env_file=None, groq_api_key="k1", nvidia_api_key="k2",
                openrouter_api_key="k3", llm_provider_order="groq,nvidia,openrouter")
    base.update(kw)
    return Settings(**base)


@pytest.mark.asyncio
async def test_uses_first_provider_when_it_succeeds():
    def handler(request):
        assert "groq" in str(request.url)
        return httpx.Response(200, json=_OK)
    client = LLMClient(_settings(), transport=httpx.MockTransport(handler))
    draft, provider = await client.complete_structured("sys", "usr")
    assert provider == "groq"
    assert isinstance(draft, CQIDraft) and draft.action == "a"


@pytest.mark.asyncio
async def test_fails_over_to_second_provider():
    def handler(request):
        if "groq" in str(request.url):
            return httpx.Response(500, json={"error": "down"})
        return httpx.Response(200, json=_OK)
    client = LLMClient(_settings(), transport=httpx.MockTransport(handler))
    draft, provider = await client.complete_structured("sys", "usr")
    assert provider == "nvidia"


@pytest.mark.asyncio
async def test_skips_providers_without_keys():
    def handler(request):
        assert "openrouter" in str(request.url)  # only provider with a key
        return httpx.Response(200, json=_OK)
    client = LLMClient(_settings(groq_api_key=None, nvidia_api_key=None),
                       transport=httpx.MockTransport(handler))
    _, provider = await client.complete_structured("sys", "usr")
    assert provider == "openrouter"


@pytest.mark.asyncio
async def test_no_keys_raises():
    client = LLMClient(_settings(groq_api_key=None, nvidia_api_key=None,
                                 openrouter_api_key=None))
    with pytest.raises(NoProviderAvailable):
        await client.complete_structured("s", "u")


@pytest.mark.asyncio
async def test_all_providers_fail_raises():
    client = LLMClient(_settings(),
                       transport=httpx.MockTransport(lambda r: httpx.Response(503)))
    with pytest.raises(NoProviderAvailable):
        await client.complete_structured("s", "u")


@pytest.mark.asyncio
async def test_empty_choices_fails_over():
    def handler(request):
        if "groq" in str(request.url):
            return httpx.Response(200, json={"choices": []})
        return httpx.Response(200, json=_OK)
    client = LLMClient(_settings(openrouter_api_key=None),
                       transport=httpx.MockTransport(handler))
    draft, provider = await client.complete_structured("sys", "usr")
    assert provider == "nvidia"


@pytest.mark.asyncio
async def test_all_empty_choices_raises():
    client = LLMClient(_settings(nvidia_api_key=None, openrouter_api_key=None),
                       transport=httpx.MockTransport(
                           lambda r: httpx.Response(200, json={"choices": []})))
    with pytest.raises(NoProviderAvailable):
        await client.complete_structured("s", "u")


@pytest.mark.asyncio
async def test_groq_404_model_falls_back_to_active_model():
    seen_models: list[str] = []

    def handler(request):
        import json as _json
        payload = _json.loads(request.content.decode())
        seen_models.append(payload["model"])
        if payload["model"] == "groq/compound":
            return httpx.Response(404, json={"error": {"code": "model_not_found"}})
        return httpx.Response(200, json=_OK)

    client = LLMClient(
        _settings(nvidia_api_key=None, openrouter_api_key=None, groq_model="groq/compound"),
        transport=httpx.MockTransport(handler),
    )
    draft, provider = await client.complete_structured("sys", "usr")
    assert provider == "groq"
    assert draft.diagnosis == "d"
    assert seen_models == ["groq/compound", "openai/gpt-oss-120b"]


@pytest.mark.asyncio
async def test_openai_provider_used_when_configured():
    def handler(request):
        assert "api.openai.com" in str(request.url)
        return httpx.Response(200, json=_OK)

    client = LLMClient(
        _settings(openai_api_key="sk-test", groq_api_key=None, nvidia_api_key=None, openrouter_api_key=None,
                  llm_provider_order="openai,groq"),
        transport=httpx.MockTransport(handler),
    )
    _, provider = await client.complete_structured("sys", "usr")
    assert provider == "openai"
