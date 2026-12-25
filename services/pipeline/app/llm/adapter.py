"""The single LLM adapter module (Ref 05 section 2). The rest of the service depends only on this interface.

Mandatory behaviours live in BaseProvider: disk cache, daily budget, repair-once, usage counters.
Concrete providers (fake, gemini, local) only implement the raw `_generate`, `_embed` and `_tts` calls.
"""
import contextlib
import contextvars
import hashlib
import json
import logging
import threading
from collections.abc import Callable, Iterator
from datetime import datetime
from pathlib import Path
from typing import Literal, Protocol

from pydantic import BaseModel, ValidationError

from app.config import Settings
from app.util.timeutil import iso, pacific_day, utcnow

log = logging.getLogger("alp.llm")

_CACHE_DIR: contextvars.ContextVar[Path | None] = contextvars.ContextVar("llm_cache_dir", default=None)


class QuotaExhausted(Exception):
    def __init__(self, retry_at: datetime, message: str = "LLM quota exhausted"):
        super().__init__(message)
        self.retry_at = retry_at


class UpstreamUnavailable(Exception):
    """5xx, timeout, network failure, or a local model that is not installed."""


class InvalidOutput(Exception):
    """Output still fails schema or semantic validation after one repair attempt."""


class LlmProvider(Protocol):
    name: str
    confidence_cap: float | None

    def generate_json(self, *, task: str, tier: Literal["bulk", "hard"], system: str, prompt: str,
                      schema: type[BaseModel], images: list[bytes] = (), thinking: Literal["low", "high"] = "low",
                      check: Callable[[BaseModel], None] | None = None) -> BaseModel: ...

    def embed(self, texts: list[str], *, kind: Literal["document", "query"]) -> list[list[float]]: ...

    def tts(self, text: str, *, language: str, voice: Literal["teacher", "student"] | None = None) -> bytes: ...

    def usage(self) -> dict: ...

    def embed_model(self) -> str: ...

    def tts_model(self) -> str: ...

    def release_pause(self) -> None: ...

    def models_used(self) -> list[str]: ...

    def reset_models_used(self) -> None: ...


@contextlib.contextmanager
def cache_scope(path: Path | None) -> Iterator[None]:
    """Route generate_json's disk cache to `path` (one llm-cache folder per job)."""
    token = _CACHE_DIR.set(path)
    try:
        yield
    finally:
        _CACHE_DIR.reset(token)


class BaseProvider:
    name = "base"
    confidence_cap: float | None = None

    def __init__(self, settings: Settings, limit: int | None):
        self.settings = settings
        self._limit = limit
        self._lock = threading.Lock()
        self._paused_until: datetime | None = None
        self._models: set[str] = set()
        self._since_release = 0
        self._usage_file = settings.data_dir / "llm-usage.json"
        self.total_calls = 0

    # ---- to implement -------------------------------------------------
    def model_for(self, tier: str) -> str:
        raise NotImplementedError

    def _generate(self, *, task: str, tier: str, system: str, prompt: str, schema: type[BaseModel],
                  images: list[bytes], thinking: str) -> str | dict:
        raise NotImplementedError

    def _embed(self, texts: list[str], kind: str) -> list[list[float]]:
        raise NotImplementedError

    def _tts(self, text: str, language: str, voice: str | None = None) -> bytes:
        raise NotImplementedError

    def embed_model(self) -> str:
        raise NotImplementedError

    def tts_model(self) -> str:
        raise NotImplementedError

    def retry_at_on_quota(self) -> datetime:
        from app.util.timeutil import next_pacific_midnight
        return next_pacific_midnight()

    # ---- budget and usage ----------------------------------------------
    def _read_usage(self) -> dict:
        try:
            data = json.loads(self._usage_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            data = {}
        if data.get("day") != pacific_day():
            data = {"day": pacific_day(), "count": 0}
        return data

    def _spend(self) -> None:
        """Count one request or raise QuotaExhausted. Called before every real provider request."""
        with self._lock:
            if self._limit is not None and self._since_release >= self._limit:
                raise self.mark_paused(self.retry_at_on_quota())
            data = self._read_usage()
            if data["count"] >= self.settings.daily_request_budget and self.name == "gemini":
                raise self.mark_paused(self.retry_at_on_quota())
            data["count"] += 1
            self._usage_file.parent.mkdir(parents=True, exist_ok=True)
            self._usage_file.write_text(json.dumps(data), encoding="utf-8")
            self._since_release += 1
            self.total_calls += 1

    def mark_paused(self, retry_at: datetime) -> QuotaExhausted:
        self._paused_until = retry_at
        return QuotaExhausted(retry_at)

    def _note_model(self, model: str) -> None:
        self._models.add(model)

    def release_pause(self) -> None:
        with self._lock:
            self._paused_until = None
            self._since_release = 0

    def usage(self) -> dict:
        paused = self._paused_until is not None and utcnow() < self._paused_until
        out = {"requestsToday": self._read_usage()["count"], "paused": paused}
        if paused and self._paused_until:
            out["resumesAt"] = iso(self._paused_until)
        return out

    def models_used(self) -> list[str]:
        return sorted(self._models)

    def reset_models_used(self) -> None:
        self._models = set()

    # ---- public calls ---------------------------------------------------
    def _cache_key(self, task, tier, system, prompt, schema, images, thinking) -> str:
        blob = {
            "provider": self.name, "model": self.model_for(tier), "task": task, "system": system,
            "prompt": prompt, "schema": schema.model_json_schema(),
            "images": [hashlib.sha256(i).hexdigest() for i in images], "thinking": thinking,
        }
        return hashlib.sha256(json.dumps(blob, sort_keys=True, ensure_ascii=False).encode()).hexdigest()

    def generate_json(self, *, task: str, tier: Literal["bulk", "hard"], system: str, prompt: str,
                      schema: type[BaseModel], images: list[bytes] = (), thinking: Literal["low", "high"] = "low",
                      check: Callable[[BaseModel], None] | None = None) -> BaseModel:
        images = list(images)
        self._note_model(self.model_for(tier))
        cache_dir = _CACHE_DIR.get()
        key = self._cache_key(task, tier, system, prompt, schema, images, thinking)
        cache_file = cache_dir / f"{key}.json" if cache_dir else None
        if cache_file and cache_file.is_file():
            try:
                cached = schema.model_validate_json(cache_file.read_text(encoding="utf-8"))
                log.info("llm call", extra={"task": task, "cache": "hit"})
                return cached
            except (ValidationError, ValueError, OSError):
                cache_file.unlink(missing_ok=True)
        result = self._call_with_repair(task, tier, system, prompt, schema, images, thinking, check)
        if cache_file:
            cache_file.parent.mkdir(parents=True, exist_ok=True)
            tmp = cache_file.with_suffix(".tmp")
            tmp.write_text(result.model_dump_json(), encoding="utf-8")
            tmp.replace(cache_file)
        return result

    def _parse(self, raw: str | dict, schema: type[BaseModel], check) -> BaseModel:
        obj = schema.model_validate(raw) if isinstance(raw, dict) else schema.model_validate_json(raw)
        if check:
            check(obj)
        return obj

    def _call_with_repair(self, task, tier, system, prompt, schema, images, thinking, check) -> BaseModel:
        self._spend()
        raw = self._generate(task=task, tier=tier, system=system, prompt=prompt, schema=schema,
                             images=images, thinking=thinking)
        try:
            result = self._parse(raw, schema, check)
            log.info("llm call", extra={"task": task, "cache": "miss", "model": self.model_for(tier)})
            return result
        except (ValidationError, ValueError) as first:
            problem = str(first)[:600]
        self._spend()
        repair_prompt = (
            f"{prompt}\n\nYour previous answer was invalid: {problem}\n"
            "Fix it. Return only JSON matching the schema. Do not add commentary."
        )
        raw = self._generate(task=task, tier=tier, system=system, prompt=repair_prompt, schema=schema,
                             images=images, thinking=thinking)
        try:
            return self._parse(raw, schema, check)
        except (ValidationError, ValueError) as second:
            raise InvalidOutput(f"{task}: {str(second)[:400]}") from second

    def embed(self, texts: list[str], *, kind: Literal["document", "query"]) -> list[list[float]]:
        self._note_model(self.embed_model())
        self._spend()
        return self._embed(texts, kind)

    def tts(self, text: str, *, language: str, voice: Literal["teacher", "student"] | None = None) -> bytes:
        """`voice` is a speaker of the audio lesson; None is the voice that reads chapters."""
        self._note_model(self.tts_model())
        self._spend()
        return self._tts(text, language, voice) if voice else self._tts(text, language)


def l2_normalise(vec: list[float]) -> list[float]:
    norm = sum(v * v for v in vec) ** 0.5
    return [v / norm for v in vec] if norm else vec


def build_provider(settings: Settings) -> BaseProvider:
    if settings.provider == "gemini":
        from app.llm.gemini import GeminiProvider
        return GeminiProvider(settings)
    if settings.provider == "local":
        from app.llm.local import LocalProvider
        return LocalProvider(settings)
    from app.llm.fake import FakeProvider
    return FakeProvider(settings)
