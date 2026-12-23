"""Registry settings, read once from the environment (names come from the architecture page)."""
from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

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
    """The folder holding tools/validate_pack.py and contracts/ (ALP_REPO_ROOT or the nearest parent)."""
    if env.get("ALP_REPO_ROOT"):
        return Path(env["ALP_REPO_ROOT"]).resolve()
    for parent in Path(__file__).resolve().parents:
        if (parent / "tools" / "validate_pack.py").is_file():
            return parent
    raise RuntimeError("tools/validate_pack.py not found; set ALP_REPO_ROOT to the repository root")


def _flag(value: str) -> bool:
    return value.strip().lower() not in {"false", "0", "no", "off"}


@dataclass(frozen=True)
class Settings:
    port: int
    data_dir: Path
    cors_origins: list[str]
    admin_token: str
    service_token: str
    strict: bool
    max_pack_mb: int
    repo_root: Path
    download_secret: str = "dev-download-secret"

    @property
    def max_pack_bytes(self) -> int:
        return self.max_pack_mb * 1024 * 1024

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> Settings:
        env = os.environ if env is None else env
        origins = env.get("CORS_ORIGINS", DEFAULT_ORIGINS)
        return cls(
            port=int(env.get("PORT", "8103")),
            data_dir=Path(env.get("DATA_DIR", "./data/registry")).resolve(),
            cors_origins=[o.strip() for o in origins.split(",") if o.strip()],
            admin_token=env.get("REGISTRY_ADMIN_TOKEN", "dev-registry-admin"),
            service_token=env.get("SERVICE_TOKEN", "dev-service-token"),
            strict=_flag(env.get("REGISTRY_STRICT", "true")),
            max_pack_mb=int(env.get("MAX_PACK_MB", "100")),
            repo_root=find_repo_root(env),
            download_secret=env.get("DOWNLOAD_TOKEN_SECRET", "dev-download-secret"),
        )
