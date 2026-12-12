"""Tutor-gateway settings, read once from the environment (names come from the architecture page)."""
from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

from .rotation import load_models, parse_keys

DEFAULT_ORIGINS = "http://localhost:5102,http://localhost:5105"


def load_dotenv(path: Path) -> None:
    """Load KEY=VALUE lines from a .env file without overriding variables that are already set."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def find_repo_root(env: Mapping[str, str]) -> Path:
    """The folder holding contracts/ (ALP_REPO_ROOT or the nearest parent)."""
    if env.get("ALP_REPO_ROOT"):
        return Path(env["ALP_REPO_ROOT"]).resolve()
    for parent in Path(__file__).resolve().parents:
        if (parent / "contracts" / "schemas" / "tutor.schema.json").is_file():
            return parent
    raise RuntimeError("contracts/schemas not found; set ALP_REPO_ROOT to the repository root")


@dataclass(frozen=True)
class Settings:
    port: int = 8104
    cors_origins: tuple[str, ...] = ("http://localhost:5102", "http://localhost:5105")
    registry_url: str = "http://localhost:8103"
    service_token: str = "dev-service-token"
    llm_provider: str = "fake"
    gemini_api_key: str = ""
    gemini_model_tutor: str = "gemini-3.1-flash-lite"
    gemini_model_embed: str = "gemini-embedding-2"
    daily_request_budget: int = 300
    min_similarity: float = 0.55
    rate_class_per_min: int = 20
    rate_ip_per_min: int = 30
    fake_quota_after: int | None = None
    ask_timeout_seconds: float = 20.0
    repo_root: Path | None = None
    gemini_api_keys: tuple[str, ...] = ()
    tutor_models: tuple[str, ...] = ()  # best first; empty means just gemini_model_tutor

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> Settings:
        env = os.environ if env is None else env
        provider = env.get("LLM_PROVIDER", "fake").strip().lower()
        if provider not in {"fake", "gemini"}:
            raise RuntimeError("LLM_PROVIDER must be 'fake' or 'gemini'")
        keys = parse_keys(env.get("GEMINI_API_KEYS", ""), env.get("GEMINI_API_KEY", ""))
        if provider == "gemini" and not keys:
            raise RuntimeError("LLM_PROVIDER=gemini needs GEMINI_API_KEYS or GEMINI_API_KEY (server-side environment only)")
        quota = env.get("FAKE_QUOTA_AFTER", "").strip()
        origins = env.get("CORS_ORIGINS", DEFAULT_ORIGINS)
        return cls(
            port=int(env.get("PORT", "8104")),
            cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()),
            registry_url=env.get("REGISTRY_URL", "http://localhost:8103").rstrip("/"),
            service_token=env.get("SERVICE_TOKEN", "dev-service-token"),
            llm_provider=provider,
            gemini_api_key=keys[0] if keys else "",
            gemini_api_keys=keys,
            tutor_models=tuple(load_models(env.get("GEMINI_MODELS_FILE", ""), "tutor",
                                           env.get("GEMINI_MODEL_TUTOR") or "gemini-3.1-flash-lite",
                                           pinned=bool(env.get("GEMINI_MODEL_TUTOR")))),
            gemini_model_tutor=env.get("GEMINI_MODEL_TUTOR", "gemini-3.1-flash-lite"),
            gemini_model_embed=env.get("GEMINI_MODEL_EMBED", "gemini-embedding-2"),
            daily_request_budget=int(env.get("DAILY_REQUEST_BUDGET", "300")),
            min_similarity=float(env.get("MIN_SIMILARITY", "0.55")),
            rate_class_per_min=int(env.get("TUTOR_RATE_CLASS_PER_MIN", "20")),
            rate_ip_per_min=int(env.get("TUTOR_RATE_IP_PER_MIN", "30")),
            fake_quota_after=int(quota) if quota else None,
            repo_root=find_repo_root(env),
        )
