"""Real Gemini provider (google-genai SDK). The only module that imports the SDK.

Every call rotates over the working models and API keys (rotation.py): a limit moves the work to the next one, and the
job pauses only when all of them are used up.
"""
import io
import logging
import random
import time
import wave
from collections.abc import Callable
from datetime import datetime, timedelta

from pydantic import BaseModel

from app.config import Settings, lesson_voice
from app.llm.adapter import BaseProvider, UpstreamUnavailable, l2_normalise
from app.llm.rotation import ANY, Rotator, quota_free_at, thinks_by_level
from app.util.timeutil import utcnow

log = logging.getLogger("alp.llm")
BACKOFF = (0.5, 1.0, 2.0)
MAX_WAIT = 65.0  # longer than this and the job pauses instead of sleeping
MAX_WAITS = 2
REFUSED_FOR = timedelta(hours=1)  # a key that was refused, or a model this key cannot use
FIRST_KEY = {"embed": 1, "bulk": 1, "hard": 2, "tts": 2}  # spread the work; the live tutor starts on key 0
CREATIVE_TASKS = {"quiz", "summary_flashcards", "lesson_plan", "lesson_topic"}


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

    def __init__(self, settings: Settings, client=None, sleep: Callable[[float], None] = time.sleep,
                 clock: Callable[[], datetime] = utcnow):
        super().__init__(settings, None)
        self._client = client  # tests inject one stub for every key
        self._clients: dict[int, object] = {}
        self._sleep = sleep
        self._clock = clock
        self.rotator = Rotator(settings.gemini_api_keys, clock)

    def client_for(self, key: int):
        if self._client is not None:
            return self._client
        if key not in self._clients:
            if not self.settings.gemini_api_keys:
                raise UpstreamUnavailable("GEMINI_API_KEY is not set")
            from google import genai
            from google.genai import types
            # v1beta: the SDK's default version has no speech and none of the newer models
            self._clients[key] = genai.Client(api_key=self.settings.gemini_api_keys[key],
                                              http_options=types.HttpOptions(api_version="v1beta", timeout=180_000))
        return self._clients[key]

    def models_for(self, role: str) -> list[str]:
        if role == "embed":  # never rotated: vectors from two models cannot be compared
            return [self.settings.model_embed]
        fallback = {"bulk": self.settings.model_bulk, "hard": self.settings.model_hard, "tts": self.settings.model_tts}
        return self.settings.gemini_models.get(role) or [fallback[role]]

    def model_for(self, tier: str) -> str:
        return self.models_for("hard" if tier == "hard" else "bulk")[0]

    def embed_model(self) -> str:
        return self.settings.model_embed

    def tts_model(self) -> str:
        return self.models_for("tts")[0]

    def _note_model(self, model: str) -> None:
        """Nothing yet: rotation records the model that really answered."""

    # ---- error mapping and rotation (one place) ----------------------------
    def _rotate(self, role: str, call: Callable[[str, object], object]):
        models, keys = self.models_for(role), range(len(self.rotator.keys))
        refused: set[tuple[str, int]] = set()  # cannot serve this request
        flaky: set[tuple[str, int]] = set()  # failed just now; try others first
        waits = server_errors = 0
        last: Exception | None = None
        while True:
            slot = self.rotator.pick(models, FIRST_KEY[role], refused | flaky)
            if slot is None and flaky:
                flaky.clear()
                continue
            if slot is None:
                free_at = self.rotator.soonest(models, refused)
                if free_at is None:
                    raise UpstreamUnavailable(f"Gemini rejected the request ({_status_of(last)})") from last
                wait = max(0.0, round((free_at - self._clock()).total_seconds(), 1))
                if wait > MAX_WAIT or waits >= MAX_WAITS:
                    raise self.mark_paused(free_at) from last
                waits += 1
                self._sleep(wait)
                self.rotator.wake(free_at)
                continue
            model, key = slot
            try:
                result = call(model, self.client_for(key))
                self._models.add(model)
                return result
            except UpstreamUnavailable:
                raise
            except Exception as exc:  # noqa: BLE001  SDK error classes vary by version; map by status code
                last, status, now = exc, _status_of(exc), self._clock()
                if status == 429:
                    log.warning("model limit reached", extra={"model": model, "key": key + 1})
                    self.rotator.rest(model, key, quota_free_at(str(exc), now, _retry_after(exc)))
                elif status in (401, 403) or (status == 400 and "api key" in str(exc).lower()):
                    log.warning("API key refused", extra={"model": model, "key": key + 1})
                    self.rotator.rest(ANY if status != 403 else model, key, now + REFUSED_FOR)
                    refused.update((m, key) for m in (models if status != 403 else [model]))
                elif status == 404:
                    self.rotator.rest(model, key, now + REFUSED_FOR)
                    refused.add(slot)
                elif status is not None and 400 <= status < 500 and status != 408:
                    refused.update((model, k) for k in keys)
                else:
                    if server_errors >= len(BACKOFF):
                        raise UpstreamUnavailable(f"Gemini unavailable: {type(exc).__name__}") from exc
                    self._sleep(BACKOFF[server_errors] + random.uniform(0, 0.25))
                    server_errors += 1
                    flaky.add(slot)

    # ---- raw calls -------------------------------------------------------
    def _generate(self, *, task, tier, system, prompt, schema: type[BaseModel], images, thinking) -> str:
        from google.genai import types
        parts = [types.Part.from_bytes(data=img, mime_type="image/jpeg" if img[:3] == b"\xff\xd8\xff" else "image/png")
                 for img in images] + [prompt]
        level = types.ThinkingLevel.HIGH if thinking == "high" else types.ThinkingLevel.LOW

        def call(model: str, client) -> str:
            config = types.GenerateContentConfig(
                system_instruction=system, response_mime_type="application/json", response_schema=schema,
                temperature=0.7 if task in CREATIVE_TASKS else 0.2,
                thinking_config=types.ThinkingConfig(thinking_level=level) if thinks_by_level(model) else None,
            )
            text = getattr(client.models.generate_content(model=model, contents=parts, config=config), "text", None)
            if not text:
                raise ValueError("empty response from model")
            return text

        return self._rotate("hard" if tier == "hard" else "bulk", call)

    def _embed(self, texts, kind) -> list[list[float]]:
        from google.genai import types
        prefix = "task: search result | query: " if kind == "query" else "title: none | text: "
        # one Content per text: plain strings are merged into a single vector by gemini-embedding-2
        contents = [types.Content(parts=[types.Part(text=prefix + t)]) for t in texts]
        response = self._rotate("embed", lambda model, client: client.models.embed_content(
            model=model, contents=contents,
            config=types.EmbedContentConfig(output_dimensionality=768)))
        vectors = [l2_normalise(list(e.values)) for e in response.embeddings]
        if len(vectors) != len(texts) or any(len(v) != 768 for v in vectors):
            raise UpstreamUnavailable("embedding response has the wrong shape")
        return vectors

    def _tts(self, text, language, voice=None) -> bytes:
        from google.genai import types
        config = types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=lesson_voice(voice) if voice else "Kore"))))

        def call(model: str, client) -> bytes:
            response = client.models.generate_content(model=model, contents=text, config=config)
            try:
                data = response.candidates[0].content.parts[0].inline_data.data
            except (AttributeError, IndexError, TypeError) as exc:
                raise ValueError("TTS response had no audio") from exc
            if not data:
                raise ValueError("TTS response had no audio")
            return data

        data = self._rotate("tts", call)
        if data[:4] == b"RIFF":
            return data
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:  # the API returns raw 24 kHz 16-bit mono PCM
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(24000)
            w.writeframes(data)
        return buf.getvalue()

