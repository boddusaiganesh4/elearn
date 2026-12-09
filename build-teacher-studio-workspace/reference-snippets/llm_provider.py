"""Interface every service's Gemini adapter implements (pipeline: app/llm/adapter.py; tutor-gateway: app/llm.py)."""
from datetime import datetime
from typing import Literal, Protocol

from pydantic import BaseModel


class QuotaExhausted(Exception):
    retry_at: datetime  # next midnight America/Los_Angeles, or now + Retry-After


class UpstreamUnavailable(Exception):
    ...


class InvalidOutput(Exception):  # after one repair attempt
    ...


class LlmProvider(Protocol):
    def generate_json(self, *, task: str, tier: Literal["bulk", "hard"], system: str, prompt: str,
                      schema: type[BaseModel], images: list[bytes] = (), thinking: Literal["low", "high"] = "low") -> BaseModel: ...

    def embed(self, texts: list[str], *, kind: Literal["document", "query"]) -> list[list[float]]: ...  # 768 dims, L2-normalised

    def tts(self, text: str, *, language: str) -> bytes: ...  # WAV 24 kHz mono; pipeline only

    def usage(self) -> dict: ...  # requestsToday, paused, resumesAt
