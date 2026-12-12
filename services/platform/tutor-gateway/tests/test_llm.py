from __future__ import annotations

import math
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any

import pytest
from conftest import make_settings
from google.genai import errors

from app.errors import InvalidOutput, QuotaExhausted, UpstreamUnavailable
from app.limits import DailyBudget, next_pacific_midnight, seconds_until
from app.llm import FakeProvider, GeminiProvider, TutorModelOutput


def test_fake_embeddings_are_deterministic_unit_vectors_without_meaning() -> None:
    provider = FakeProvider(DailyBudget(100))
    a, b = provider.embed(["chlorophyll", "chlorophyll leaf"], kind="query")
    again = provider.embed(["chlorophyll"], kind="query")[0]
    assert a == again and len(a) == 768 and math.isclose(sum(x * x for x in a), 1.0, rel_tol=1e-6)
    assert sum(x * y for x, y in zip(a, b, strict=True)) < 0.3  # similar texts are not similar


def test_fake_quota_after_n_raises_on_request_n_plus_one() -> None:
    provider = FakeProvider(DailyBudget(100), quota_after=2)
    provider.embed(["a"], kind="query")
    provider.embed(["b"], kind="query")
    with pytest.raises(QuotaExhausted) as raised:
        provider.embed(["c"], kind="query")
    assert raised.value.retry_at > datetime.now(UTC) and provider.usage()["requestsToday"] == 2


def test_daily_budget_resets_at_pacific_midnight() -> None:
    now = [datetime(2026, 12, 6, 20, 0, tzinfo=UTC)]  # 12:00 in Los Angeles
    budget = DailyBudget(2, clock=lambda: now[0])
    budget.consume()
    budget.consume()
    with pytest.raises(QuotaExhausted) as raised:
        budget.consume()
    assert raised.value.retry_at == datetime(2026, 12, 7, 8, 0, tzinfo=UTC)  # 00:00 PST = 08:00 UTC
    now[0] = raised.value.retry_at
    budget.consume()
    assert budget.count == 1


def test_pacific_midnight_handles_daylight_saving() -> None:
    assert next_pacific_midnight(datetime(2026, 7, 1, 12, 0, tzinfo=UTC)) == datetime(2026, 7, 2, 7, 0, tzinfo=UTC)
    assert seconds_until(datetime(2026, 7, 2, 7, 0, tzinfo=UTC), datetime(2026, 7, 2, 6, 59, 30, tzinfo=UTC)) == 30
    assert seconds_until(datetime(2026, 7, 2, 7, 0, tzinfo=UTC), datetime(2026, 7, 3, tzinfo=UTC)) == 1


class FakeModels:
    def __init__(self, script: list[Any]) -> None:
        self.script, self.calls, self.kwargs = script, 0, []

    def _next(self, **kwargs: Any) -> Any:
        self.calls += 1
        self.kwargs.append(kwargs)
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    def generate_content(self, **kwargs: Any) -> Any:
        return SimpleNamespace(text=self._next(**kwargs))

    def embed_content(self, **kwargs: Any) -> Any:
        return SimpleNamespace(embeddings=[SimpleNamespace(values=v) for v in self._next(**kwargs)])


def gemini(script: list[Any], budget: int = 100) -> tuple[GeminiProvider, FakeModels, list[float]]:
    models, sleeps = FakeModels(script), []
    provider = GeminiProvider(make_settings(llm_provider="gemini", gemini_api_key="k"), DailyBudget(budget),
                              client=SimpleNamespace(models=models), sleep=sleeps.append)
    return provider, models, sleeps


def generate(provider: GeminiProvider) -> TutorModelOutput:
    result = provider.generate_json(task="tutor_answer", tier="bulk", system="s", prompt="p", schema=TutorModelOutput)
    assert isinstance(result, TutorModelOutput)
    return result


GOOD = '{"grounded": true, "answer": "ठीक है", "paragraphIds": ["p003"], "followUps": []}'


def test_gemini_returns_validated_output_and_sends_schema_and_system() -> None:
    provider, models, _ = gemini([GOOD])
    out = generate(provider)
    assert out.grounded and out.paragraph_ids == ["p003"]
    config = models.kwargs[0]["config"]
    assert config.system_instruction == "s" and config.response_mime_type == "application/json"
    assert "paragraphIds" in config.response_json_schema["properties"]
    assert models.kwargs[0]["model"] == "gemini-3.1-flash-lite"


def test_gemini_429_is_quota_exhausted_without_retrying() -> None:
    err = errors.ClientError(429, {"error": {"message": "Quota exceeded", "status": "RESOURCE_EXHAUSTED"}})
    provider, models, sleeps = gemini([err])
    with pytest.raises(QuotaExhausted) as raised:
        generate(provider)
    assert models.calls == 1 and sleeps == [] and raised.value.retry_at > datetime.now(UTC)


def test_gemini_daily_429_waits_until_pacific_midnight() -> None:
    message = "Quota exceeded: GenerateRequestsPerDay"
    err = errors.ClientError(429, {"error": {"message": message, "status": "RESOURCE_EXHAUSTED"}})
    provider, _, _ = gemini([err])
    with pytest.raises(QuotaExhausted) as raised:
        generate(provider)
    assert raised.value.retry_at == next_pacific_midnight(datetime.now(UTC))


def test_gemini_5xx_is_retried_with_backoff_then_unavailable() -> None:
    boom = errors.ServerError(503, {"error": {"message": "overloaded", "status": "UNAVAILABLE"}})
    provider, models, sleeps = gemini([boom, boom, boom, boom])
    with pytest.raises(UpstreamUnavailable):
        generate(provider)
    assert models.calls == 4 and len(sleeps) == 3
    assert [round(s) for s in sleeps] == [1, 1, 2] or all(0.5 <= s <= 2.5 for s in sleeps)


def test_gemini_recovers_after_one_5xx() -> None:
    provider, models, sleeps = gemini([errors.ServerError(500, {"error": {"message": "x"}}), GOOD])
    assert generate(provider).grounded and models.calls == 2 and len(sleeps) == 1


def test_gemini_network_error_is_retried() -> None:
    provider, models, _ = gemini([ConnectionError("reset"), GOOD])
    assert generate(provider).grounded and models.calls == 2


def test_gemini_client_error_other_than_429_is_not_retried() -> None:
    provider, models, _ = gemini([errors.ClientError(403, {"error": {"message": "bad key"}})])
    with pytest.raises(UpstreamUnavailable):
        generate(provider)
    assert models.calls == 1


def test_gemini_repairs_invalid_output_once_then_gives_up() -> None:
    provider, models, _ = gemini(["not json", GOOD])
    assert generate(provider).grounded and models.calls == 2
    assert "invalid" in models.kwargs[1]["contents"]
    provider, models, _ = gemini(["not json", "still not json"])
    with pytest.raises(InvalidOutput):
        generate(provider)
    assert models.calls == 2


def test_gemini_counts_every_request_against_the_budget() -> None:
    provider, models, _ = gemini([GOOD, GOOD], budget=1)
    generate(provider)
    with pytest.raises(QuotaExhausted):
        generate(provider)
    assert models.calls == 1


def test_gemini_embed_uses_query_prefix_768_dims_and_normalises() -> None:
    provider, models, _ = gemini([[[3.0] + [0.0] * 767]])
    (vector,) = provider.embed(["क्लोरोफिल क्या है?"], kind="query")
    assert vector[0] == pytest.approx(1.0) and len(vector) == 768
    sent = models.kwargs[0]
    assert len(sent["contents"]) == 1 and sent["contents"][0].parts[0].text.startswith("task: search result | query: ")
    assert sent["config"].output_dimensionality == 768 and sent["model"] == "gemini-embedding-2"


def test_gemini_embed_rejects_wrong_shape() -> None:
    provider, _, _ = gemini([[[1.0, 0.0]]])
    with pytest.raises(InvalidOutput):
        provider.embed(["x"], kind="query")
