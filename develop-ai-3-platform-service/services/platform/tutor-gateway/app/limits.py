"""Rate limits (token buckets per class code and per client IP) and the global daily request budget."""
from __future__ import annotations

import math
import threading
import time
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from .errors import QuotaExhausted

PACIFIC = ZoneInfo("America/Los_Angeles")
IDLE_SECONDS = 120.0


def next_pacific_midnight(now: datetime) -> datetime:
    """The next 00:00 in America/Los_Angeles (when Gemini daily limits reset), as an aware UTC datetime."""
    local = now.astimezone(PACIFIC)
    start = datetime(local.year, local.month, local.day, tzinfo=PACIFIC)
    return (start + timedelta(days=1)).astimezone(UTC)


def seconds_until(moment: datetime, now: datetime | None = None) -> int:
    return max(1, math.ceil((moment - (now or datetime.now(UTC))).total_seconds()))


class RateLimiter:
    """Token bucket per key: `per_minute` requests of burst, refilled continuously."""

    def __init__(self, per_minute: int, clock: Callable[[], float] = time.monotonic, max_keys: int = 10_000) -> None:
        self.capacity = float(per_minute)
        self.rate = per_minute / 60.0
        self._clock, self._max_keys = clock, max_keys
        self._buckets: dict[str, tuple[float, float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> int:
        """0 when the request is allowed (and a token is spent); otherwise whole seconds to wait."""
        with self._lock:
            now = self._clock()
            tokens, last = self._buckets.get(key, (self.capacity, now))
            tokens = min(self.capacity, tokens + (now - last) * self.rate)
            if tokens >= 1.0:
                self._buckets[key] = (tokens - 1.0, now)
                self._evict(now)
                return 0
            self._buckets[key] = (tokens, now)
            return max(1, math.ceil((1.0 - tokens) / self.rate)) if self.rate else 60

    def _evict(self, now: float) -> None:
        if len(self._buckets) > self._max_keys:
            self._buckets = {k: v for k, v in self._buckets.items() if now - v[1] < IDLE_SECONDS}


class DailyBudget:
    """Counts every model request. At the limit it raises QuotaExhausted until the next Pacific midnight."""

    def __init__(self, limit: int, clock: Callable[[], datetime] | None = None) -> None:
        self.limit = limit
        self._clock = clock or (lambda: datetime.now(UTC))
        self._lock = threading.Lock()
        self._resets_at: datetime | None = None
        self.count = 0

    def consume(self) -> None:
        with self._lock:
            now = self._clock()
            if self._resets_at is None or now >= self._resets_at:
                self.count, self._resets_at = 0, next_pacific_midnight(now)
            if self.count >= self.limit:
                raise QuotaExhausted(self._resets_at)
            self.count += 1
