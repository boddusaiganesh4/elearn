"""Environment configuration (variable names from Ref 02 section 5)."""
import os
from dataclasses import dataclass
from pathlib import Path

PIPELINE_VERSION = "1.0.0"
LANGUAGE_NAMES = {
    "hi": "Hindi", "kn": "Kannada", "ta": "Tamil", "te": "Telugu", "mr": "Marathi", "bn": "Bengali",
    "gu": "Gujarati", "ml": "Malayalam", "or": "Odia", "pa": "Punjabi", "as": "Assamese",
}


def _load_dotenv(path: Path) -> None:
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip())


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    return int(raw) if raw else default


@dataclass(frozen=True)
class Settings:
    port: int
    data_dir: Path
    provider: str
    gemini_api_key: str
    model_bulk: str
    model_hard: str
    model_tts: str
    model_embed: str
    daily_request_budget: int
    max_upload_mb: int
    fake_quota_after: int | None
    local_translate_model: str
    local_llm_gguf: str
    local_embed_model: str

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @classmethod
    def from_env(cls, load_dotenv: bool = True) -> "Settings":
        if load_dotenv:
            _load_dotenv(Path(__file__).resolve().parent.parent / ".env")
        provider = os.environ.get("LLM_PROVIDER", "fake").strip() or "fake"
        if provider not in {"fake", "gemini", "local"}:
            raise ValueError(f"LLM_PROVIDER must be gemini, local or fake (got {provider!r})")
        quota_after = os.environ.get("FAKE_QUOTA_AFTER", "").strip()
        return cls(
            port=_int("PORT", 8101),
            data_dir=Path(os.environ.get("DATA_DIR") or "./data/pipeline").resolve(),
            provider=provider,
            gemini_api_key=os.environ.get("GEMINI_API_KEY", ""),
            model_bulk=os.environ.get("GEMINI_MODEL_BULK") or "gemini-3.1-flash-lite",
            model_hard=os.environ.get("GEMINI_MODEL_HARD") or "gemini-3.5-flash",
            model_tts=os.environ.get("GEMINI_MODEL_TTS") or "gemini-3.8-flash-lite-tts",
            model_embed=os.environ.get("GEMINI_MODEL_EMBED") or "gemini-embedding-2",
            daily_request_budget=_int("DAILY_REQUEST_BUDGET", 400),
            max_upload_mb=_int("MAX_UPLOAD_MB", 50),
            fake_quota_after=int(quota_after) if quota_after else None,
            local_translate_model=os.environ.get("LOCAL_TRANSLATE_MODEL", ""),
            local_llm_gguf=os.environ.get("LOCAL_LLM_GGUF", ""),
            local_embed_model=os.environ.get("LOCAL_EMBED_MODEL", ""),
        )
