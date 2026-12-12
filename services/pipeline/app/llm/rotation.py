"""Which Gemini model and API key to use next.

The same file lives in services/pipeline/app/llm/ and services/platform/tutor-gateway/app/ (a test keeps them equal).
Models are tried newest first; each one on every key before falling back to an older model. A (model, key) pair that
hits a limit rests until the limit is over. No SDK imports and no network here.
"""
import json
import re
import threading
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

ANY = "*"  # as a model name: every model on that key
DEFAULT_WAIT = 20.0
_RETRY_IN = re.compile(r"(?:retry in |retryDelay\W{1,6})(\d+(?:\.\d+)?)s", re.IGNORECASE)


def parse_keys(many: str, one: str = "") -> tuple[str, ...]:
    """GEMINI_API_KEYS (comma separated), else GEMINI_API_KEY."""
    return tuple(dict.fromkeys(k.strip() for k in (many or one or "").split(",") if k.strip()))


def load_models(models_file: str, role: str, configured: str, pinned: bool = False) -> list[str]:
    """The ranked list written by scripts/gemini_models.py. Without it, just the configured model.
    `pinned`: the model was set on purpose in the environment, so it stays first."""
    try:
        ranked = list(json.loads(Path(models_file).read_text(encoding="utf-8"))["roles"][role]) if models_file else []
    except (OSError, ValueError, KeyError, TypeError):
        ranked = []
    if not ranked:
        return [configured]
    return list(dict.fromkeys([configured, *ranked])) if pinned else ranked


def thinks_by_level(model: str) -> bool:
    """Only Gemini 3 and later (and the -latest aliases) accept thinking_level; older and Gemma models reject it."""
    return bool(re.match(r"gemini-([3-9]|\d\d)\b", model) or (model.startswith("gemini-") and model.endswith("-latest")))


def next_reset(now: datetime) -> datetime:
    """Free-tier daily limits reset at midnight Pacific time."""
    local = now.astimezone(ZoneInfo("America/Los_Angeles"))
    return datetime.combine(local.date() + timedelta(days=1), datetime.min.time(), local.tzinfo).astimezone(UTC)


def quota_free_at(message: str, now: datetime, retry_after: float | None = None, default: float = DEFAULT_WAIT) -> datetime:
    """When a 429 is over: next reset for a daily (or zero) limit, else the delay Google asked for."""
    squashed = message.lower().replace(" ", "").replace("_", "")
    if "perday" in squashed or re.search(r"limit:0(?!\d)", squashed):
        return next_reset(now)
    asked = _RETRY_IN.search(message)
    seconds = retry_after if retry_after is not None else float(asked[1]) if asked else default
    return now + timedelta(seconds=seconds)


class Rotator:
    def __init__(self, keys: tuple[str, ...], clock: Callable[[], datetime] = lambda: datetime.now(UTC)) -> None:
        self.keys = keys or ("",)
        self.clock = clock
        self._resting: dict[tuple[str, int], datetime] = {}
        self._lock = threading.Lock()

    def _free_at(self, model: str, key: int, now: datetime) -> datetime:
        return max(self._resting.get((model, key), now), self._resting.get((ANY, key), now))

    def pick(self, models: list[str], start: int = 0, skip: set[tuple[str, int]] = frozenset()) -> tuple[str, int] | None:
        """The best free (model, key index). `start` gives each kind of work its own first key."""
        with self._lock:
            now = self.clock()
            for model in models:
                for offset in range(len(self.keys)):
                    key = (start + offset) % len(self.keys)
                    if (model, key) not in skip and self._free_at(model, key, now) <= now:
                        return model, key
        return None

    def rest(self, model: str, key: int, until: datetime) -> None:
        with self._lock:
            self._resting[model, key] = max(until, self._resting.get((model, key), until))

    def soonest(self, models: list[str], skip: set[tuple[str, int]] = frozenset()) -> datetime | None:
        """The first moment one of these is usable; None when every one of them is skipped."""
        with self._lock:
            now = self.clock()  # one reading: a second one is already later
            return min((self._free_at(m, k, now) for m in models for k in range(len(self.keys)) if (m, k) not in skip),
                       default=None)

    def wake(self, until: datetime) -> None:
        """Call after waiting until `until`."""
        with self._lock:
            self._resting = {slot: at for slot, at in self._resting.items() if at > until}
