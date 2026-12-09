"""In-memory caches: a small TTL + LRU map, and the normalised question used in answer-cache keys."""
from __future__ import annotations

import re
import threading
import time
import unicodedata
from collections import OrderedDict
from collections.abc import Callable
from typing import Generic, TypeVar

K = TypeVar("K")
V = TypeVar("V")
EDGE_PUNCTUATION = " \t\n.,;:!?\u0964\u0965\"'()[]"


class TtlCache(Generic[K, V]):
    def __init__(self, maxsize: int, ttl_seconds: float | None, clock: Callable[[], float] = time.monotonic) -> None:
        self.maxsize, self.ttl, self._clock = maxsize, ttl_seconds, clock
        self._items: OrderedDict[K, tuple[float, V]] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: K) -> V | None:
        with self._lock:
            found = self._items.get(key)
            if found is None:
                return None
            stored_at, value = found
            if self.ttl is not None and self._clock() - stored_at > self.ttl:
                del self._items[key]
                return None
            self._items.move_to_end(key)
            return value

    def set(self, key: K, value: V) -> None:
        with self._lock:
            self._items[key] = (self._clock(), value)
            self._items.move_to_end(key)
            while len(self._items) > self.maxsize:
                self._items.popitem(last=False)

    def __len__(self) -> int:
        return len(self._items)


def normalise_question(question: str) -> str:
    """NFC, case-folded, single spaces, no punctuation at the edges (so trivial variants share a cache entry)."""
    text = re.sub(r"\s+", " ", unicodedata.normalize("NFC", question)).casefold()
    return text.strip(EDGE_PUNCTUATION)
