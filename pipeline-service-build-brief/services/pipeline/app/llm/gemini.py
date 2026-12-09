"""Real Gemini provider (google-genai SDK). The only module that imports the SDK.

Unverified against a live key in this build; see HANDOFF.md ("Things the integrator must verify").
"""
import io
import logging
import random
import time
import wave
from collections.abc import Callable
from datetime import timedelta

from pydantic import BaseModel

from app.config import Settings
from app.llm.adapter import BaseProvider, UpstreamUnavailable, l2_normalise
from app.util.timeutil import next_pacific_midnight, utcnow

log = logging.getLogger("alp.llm")
BACKOFF = (0.5, 1.0, 2.0)
DEFAULT_RETRY_AFTER = 20.0
CREATIVE_TASKS = {"quiz", "summary_flashcards"}


def _status_of(exc: Exception) -> int | None:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    return code if isinstance(code, int) else None


def _retry_after(exc: Exception) -> float | None:
    headers = getattr(getattr(exc, "response", None), "headers", None)
    try:
        return float(headers["retry-after"]) if headers and "retry-after" in headers else None
    except (TypeError, ValueError):
        return None


class GeminiProvider(BaseProvider):
    name = "gemini"

    def __init__(self, settings: Settings, client=None, sleep: Callable[[float], None] = time.sleep):
        super().__init__(settings, None)
        self._client = client
        self._sleep = sleep

    @property
    def client(self):
        if self._client is None:
            if not self.settings.gemini_api_key:
                raise UpstreamUnavailable("GEMINI_API_KEY is not set")
            from google import genai
            self._client = genai.Client(api_key=self.settings.gemini_api_key)
        return self._client

    def model_for(self, tier: str) -> str:
        return self.settings.model_hard if tier == "hard" else self.settings.model_bulk

    def embed_model(self) -> str:
        return self.settings.model_embed

    def tts_model(self) -> str:
        return self.settings.model_tts

    # ---- error mapping (one place) ---------------------------------------
    def _with_retries(self, call: Callable[[], object]):
        quota_waits = 0
        server_tries = 0
        while True:
            try:
                return call()
            except UpstreamUnavailable:
                raise
            except Exception as exc:  # noqa: BLE001  SDK error classes vary by version; map by status code
                status = _status_of(exc)
                if status == 429:
                    wait = _retry_after(exc)
                    if quota_waits >= 2:
                        retry_at = next_pacific_midnight() if wait is None else utcnow() + timedelta(seconds=wait)
                        raise self.mark_paused(retry_at) from exc
                    quota_waits += 1
                    self._sleep(wait if wait is not None else DEFAULT_RETRY_AFTER)
                elif status is None or status >= 500:
                    if server_tries >= len(BACKOFF):
                        raise UpstreamUnavailable(f"Gemini unavailable: {type(exc).__name__}") from exc
                    self._sleep(BACKOFF[server_tries] + random.uniform(0, 0.25))
                    server_tries += 1
                else:
                    raise UpstreamUnavailable(f"Gemini rejected the request ({status})") from exc

    # ---- raw calls -------------------------------------------------------
    def _generate(self, *, task, tier, system, prompt, schema: type[BaseModel], images, thinking) -> str:
        from google.genai import types
        parts = [types.Part.from_bytes(data=img, mime_type="image/png") for img in images] + [prompt]
        config = types.GenerateContentConfig(
            system_instruction=system, response_mime_type="application/json", response_schema=schema,
            temperature=0.7 if task in CREATIVE_TASKS else 0.2,
            thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.HIGH if thinking == "high" else types.ThinkingLevel.LOW),
        )
        response = self._with_retries(lambda: self.client.models.generate_content(
            model=self.model_for(tier), contents=parts, config=config))
        text = getattr(response, "text", None)
        if not text:
            raise ValueError("empty response from model")
        return text

    def _embed(self, texts, kind) -> list[list[float]]:
        from google.genai import types
        prefix = "task: search result | query: " if kind == "query" else "title: none | text: "
        response = self._with_retries(lambda: self.client.models.embed_content(
            model=self.settings.model_embed, contents=[prefix + t for t in texts],
            config=types.EmbedContentConfig(output_dimensionality=768)))
        vectors = [l2_normalise(list(e.values)) for e in response.embeddings]
        if len(vectors) != len(texts) or any(len(v) != 768 for v in vectors):
            raise UpstreamUnavailable("embedding response has the wrong shape")
        return vectors

    def _tts(self, text, language) -> bytes:
        from google.genai import types
        config = types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Kore"))))
        response = self._with_retries(lambda: self.client.models.generate_content(
            model=self.settings.model_tts, contents=text, config=config))
        try:
            data = response.candidates[0].content.parts[0].inline_data.data
        except (AttributeError, IndexError, TypeError) as exc:
            raise UpstreamUnavailable("TTS response had no audio") from exc
        if data[:4] == b"RIFF":
            return data
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:  # the API returns raw 24 kHz 16-bit mono PCM
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(24000)
            w.writeframes(data)
        return buf.getvalue()

