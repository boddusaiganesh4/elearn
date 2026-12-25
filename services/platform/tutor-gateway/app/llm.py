"""The one module that talks to a model (Ref 05 section 2). The rest of the service depends only on LlmProvider.

Providers: FakeProvider (deterministic, no key, LLM_PROVIDER=fake) and GeminiProvider (LLM_PROVIDER=gemini).
Errors raised: QuotaExhausted, UpstreamUnavailable, InvalidOutput (defined in errors.py, re-exported here).
"""
from __future__ import annotations

import hashlib
import logging
import random
import re
import time
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any, Literal, Protocol

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from pydantic.alias_generators import to_camel

from .config import Settings
from .errors import InvalidOutput, QuotaExhausted, UpstreamUnavailable
from .limits import DailyBudget, next_pacific_midnight
from .obs import log
from .rotation import ANY, Rotator, quota_free_at, thinks_by_level

__all__ = ["FakeProvider", "GeminiProvider", "InvalidOutput", "LlmProvider", "QuotaExhausted", "TutorModelOutput",
           "UpstreamUnavailable", "build_provider"]

DIMENSIONS = 768
RETRY_DELAYS = (0.5, 1.0, 2.0)
RETRY_DEADLINE_SECONDS = 15.0
DEFAULT_RETRY_AFTER = 60.0  # seconds, when a 429 does not say
REFUSED_FOR = timedelta(hours=1)  # a key that was refused, or a model this key cannot use
SENTENCE_END = re.compile(r"(?<=[.?!\u0964])\s+")


class TutorModelOutput(BaseModel):
    """What the model must return. Wire names are camelCase (paragraphIds, followUps)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)
    grounded: bool
    answer: str = ""
    paragraph_ids: list[str] = Field(default_factory=list)
    follow_ups: list[str] = Field(default_factory=list)


class LlmProvider(Protocol):
    semantic: bool  # True when embed() returns real semantic vectors

    def generate_json(self, *, task: str, tier: Literal["bulk", "hard"], system: str, prompt: str,
                      schema: type[BaseModel], images: tuple[bytes, ...] = (),
                      thinking: Literal["low", "high"] = "low") -> BaseModel: ...

    def embed(self, texts: list[str], *, kind: Literal["document", "query"]) -> list[list[float]]: ...

    def usage(self) -> dict[str, Any]: ...


def _unit_vector(seed_text: str) -> list[float]:
    seed = int.from_bytes(hashlib.sha256(seed_text.encode("utf-8")).digest()[:8], "big")
    vector = np.random.default_rng(seed).standard_normal(DIMENSIONS)
    return (vector / np.linalg.norm(vector)).tolist()


class FakeProvider:
    """Deterministic and instant. Embeddings carry no meaning, so the gateway uses the lexical path with it."""

    semantic = False

    def __init__(self, budget: DailyBudget, quota_after: int | None = None) -> None:
        self._budget, self._quota_after = budget, quota_after
        self.requests = 0
        self.generate_calls = 0
        self.embed_calls = 0

    def _count(self) -> None:
        if self._quota_after is not None and self.requests >= self._quota_after:
            raise QuotaExhausted(next_pacific_midnight(datetime.now(UTC)))
        self._budget.consume()
        self.requests += 1

    def generate_json(self, *, task: str, tier: Literal["bulk", "hard"], system: str, prompt: str,
                      schema: type[BaseModel], images: tuple[bytes, ...] = (),
                      thinking: Literal["low", "high"] = "low") -> BaseModel:
        self._count()
        self.generate_calls += 1
        if task == "tutor_intent":
            return schema.model_validate({"intent": "question"})
        mode = (re.search(r"^MODE: (\w+)$", system, re.M) or [None, "new_to_this"])[1]
        language = (re.search(r"^LANGUAGE: (\w+)$", system, re.M) or [None, "English"])[1]
        body = prompt.split("RECENT TURNS", 1)[0]
        found = re.findall(r"^\[(p\d{3,4})\] (.+)$", body, re.M)
        if not found:
            return schema.model_validate({"grounded": False, "answer": "", "paragraphIds": [], "followUps": []})
        paragraph_id, text = found[0]
        sentences = [s for s in SENTENCE_END.split(text) if s]
        hindi = language == "Hindi"
        if mode == "guided_hints":
            hint, ask = ("संकेत:", "आपको क्या लगता है?") if hindi else ("Hint:", "What do you think?")
            answer = f"[hint] {hint} {sentences[0]} {ask}"
        elif mode == "exam_revision":
            answer = "[points] " + " ".join(f"{n}. {s}" for n, s in enumerate(sentences[:3], 1))
        elif mode == "check_understanding":
            ask = "अपने शब्दों में बताइए:" if hindi else "In your own words:"
            answer = f"[check] {ask} {sentences[0].rstrip('।.')}?"
        else:
            answer = text
        return schema.model_validate({"grounded": True, "answer": answer, "paragraphIds": [paragraph_id], "followUps": []})

    def embed(self, texts: list[str], *, kind: Literal["document", "query"]) -> list[list[float]]:
        self._count()
        self.embed_calls += 1
        return [_unit_vector(f"{kind}:{t}") for t in texts]

    def usage(self) -> dict[str, Any]:
        return {"requestsToday": self.requests, "paused": False, "resumesAt": None,
                "generateCalls": self.generate_calls, "embedCalls": self.embed_calls}


class GeminiProvider:
    """Real Gemini through the official google-genai SDK. Every upstream request is counted against the budget."""

    semantic = True

    def __init__(self, settings: Settings, budget: DailyBudget, client: Any = None,
                 sleep: Callable[[float], None] = time.sleep) -> None:
        from google.genai import types

        self._types = types
        self._settings, self._budget, self._sleep = settings, budget, sleep
        self._client = client  # tests inject one stub for every key
        self._clients: dict[int, Any] = {}
        self.rotator = Rotator(settings.gemini_api_keys or (settings.gemini_api_key,))
        self.requests = 0

    def client_for(self, key: int) -> Any:
        if self._client is not None:
            return self._client
        if key not in self._clients:
            from google import genai

            # v1beta: the SDK's default version has none of the newer models
            self._clients[key] = genai.Client(
                api_key=self.rotator.keys[key],
                http_options=self._types.HttpOptions(api_version="v1beta",
                                                     timeout=int(self._settings.ask_timeout_seconds * 1000)))
        return self._clients[key]

    def usage(self) -> dict[str, Any]:
        return {"requestsToday": self._budget.count, "paused": False, "resumesAt": None}

    def _request(self, models: list[str], call: Callable[[str, Any], Any]) -> Any:
        """Rotate over (model, key). A limit moves on at once: a learner is waiting, so never sleep for quota."""
        from google.genai import errors

        began = time.monotonic()
        keys = range(len(self.rotator.keys))
        refused: set[tuple[str, int]] = set()  # cannot serve this request
        flaky: set[tuple[str, int]] = set()  # failed just now; try others first
        failures, status, last = 0, None, "unknown"
        while True:
            slot = self.rotator.pick(models, 0, refused | flaky)
            if slot is None and flaky:
                flaky.clear()
                continue
            if slot is None:
                free_at = self.rotator.soonest(models, refused)
                if free_at is None:
                    raise UpstreamUnavailable(f"model request rejected ({status})")
                raise QuotaExhausted(free_at)
            model, key = slot
            self._budget.consume()
            try:
                return call(model, self.client_for(key))
            except Exception as exc:  # noqa: BLE001 - classified here, never leaked to clients
                status = exc.code if isinstance(exc, errors.APIError) else None
                now = datetime.now(UTC)
                if status == 429:
                    log(logging.WARNING, "model limit reached", model=model, key=key + 1)
                    self.rotator.rest(model, key, quota_free_at(str(exc), now, default=DEFAULT_RETRY_AFTER))
                elif status in (401, 403) or (status == 400 and "api key" in str(exc).lower()):
                    log(logging.WARNING, "API key refused", model=model, key=key + 1)
                    self.rotator.rest(ANY if status != 403 else model, key, now + REFUSED_FOR)
                    refused.update((m, key) for m in (models if status != 403 else [model]))
                elif status == 404:
                    self.rotator.rest(model, key, now + REFUSED_FOR)
                    refused.add(slot)
                elif status is not None and status < 500 and status != 408:
                    refused.update((model, k) for k in keys)
                else:  # server, network and timeout errors
                    last = type(exc).__name__
                    if failures >= len(RETRY_DELAYS) or time.monotonic() - began > RETRY_DEADLINE_SECONDS:
                        break
                    delay = RETRY_DELAYS[failures]
                    failures += 1
                    flaky.add(slot)
                    self._sleep(delay + random.uniform(0, delay / 4))
        log(logging.WARNING, "model unavailable", error=last)
        raise UpstreamUnavailable("the model could not be reached")

    def generate_json(self, *, task: str, tier: Literal["bulk", "hard"], system: str, prompt: str,
                      schema: type[BaseModel], images: tuple[bytes, ...] = (),
                      thinking: Literal["low", "high"] = "low") -> BaseModel:
        types = self._types
        level = types.ThinkingLevel.HIGH if thinking == "high" else types.ThinkingLevel.LOW
        models = list(self._settings.tutor_models) or [self._settings.gemini_model_tutor]

        def call(model: str, client: Any, contents: str) -> tuple[str, str]:
            config = types.GenerateContentConfig(
                system_instruction=system, response_mime_type="application/json",
                response_json_schema=schema.model_json_schema(by_alias=True), temperature=0.2,
                thinking_config=types.ThinkingConfig(thinking_level=level) if thinks_by_level(model) else None)
            return model, client.models.generate_content(model=model, contents=contents, config=config).text or ""

        text = prompt
        problem = ""
        for _ in range(2):  # one call, then one repair attempt
            began = time.monotonic()
            model, reply = self._request(models, lambda m, c, contents=text: call(m, c, contents))
            log(logging.INFO, "model call", task=task, model=model, ms=round((time.monotonic() - began) * 1000))
            try:
                return schema.model_validate_json(reply)
            except ValidationError as exc:
                problem = str(exc)[:300]
                text = f"{prompt}\n\nYour previous output was invalid ({problem}). Return corrected JSON only."
        raise InvalidOutput(problem)

    def embed(self, texts: list[str], *, kind: Literal["document", "query"]) -> list[list[float]]:
        prefix = "task: search result | query: " if kind == "query" else "title: none | text: "
        types = self._types
        # one model only (the pack's vectors were made with it); the keys rotate
        # one Content per text: plain strings are merged into a single vector by gemini-embedding-2
        contents = [types.Content(parts=[types.Part(text=prefix + t)]) for t in texts]
        response = self._request([self._settings.gemini_model_embed], lambda model, client: client.models.embed_content(
            model=model, contents=contents,
            config=types.EmbedContentConfig(output_dimensionality=DIMENSIONS)))
        vectors = [np.asarray(e.values, dtype=np.float64) for e in response.embeddings or []]
        if len(vectors) != len(texts) or any(v.shape[0] != DIMENSIONS for v in vectors):
            raise InvalidOutput("embedding response has the wrong shape")
        return [(v / np.linalg.norm(v)).tolist() for v in vectors]


def build_provider(settings: Settings, budget: DailyBudget) -> LlmProvider:
    if settings.llm_provider == "gemini":
        return GeminiProvider(settings, budget)
    return FakeProvider(budget, settings.fake_quota_after)
