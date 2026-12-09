"""Small HTTP helpers: ETag matching, byte ranges, content types, chunked file reads."""
from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

CONTENT_TYPES = {
    ".json": "application/json", ".opus": "audio/ogg", ".svg": "image/svg+xml",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
}
UNSATISFIABLE = "unsatisfiable"


def content_type_for(path: str) -> str:
    return CONTENT_TYPES.get(Path(path).suffix.lower(), "application/octet-stream")


def strong_etag(sha256_hex: str) -> str:
    return f'"{sha256_hex}"'


def etag_matches(header: str | None, etag: str) -> bool:
    """If-None-Match evaluation (weak comparison, as RFC 9110 requires for this header)."""
    if not header:
        return False
    if header.strip() == "*":
        return True
    wanted = etag.removeprefix("W/")
    return any(tag.strip().removeprefix("W/") == wanted for tag in header.split(","))


def if_range_allows(header: str | None, etag: str) -> bool:
    """If-Range: honour the Range header only when the validator is the current strong ETag."""
    return header is None or header.strip() == etag


def parse_range(header: str | None, size: int) -> tuple[int, int] | str | None:
    """Single 'bytes=' range. Returns (start, end) inclusive, UNSATISFIABLE, or None to ignore the header."""
    if not header or not header.startswith("bytes=") or "," in header:
        return None
    spec = header[len("bytes="):].strip()
    first, dash, last = spec.partition("-")
    if not dash or not (first.isdigit() or first == "") or not (last.isdigit() or last == "") or spec == "-":
        return None
    if first == "":  # suffix range: the last N bytes
        length = int(last)
        if length == 0 or size == 0:
            return UNSATISFIABLE
        return max(size - length, 0), size - 1
    start = int(first)
    end = size - 1 if last == "" else min(int(last), size - 1)
    if start >= size or (last != "" and int(last) < start):
        return UNSATISFIABLE if start >= size else None
    return start, end


def iter_file(path: Path, start: int, end: int, chunk: int = 64 * 1024) -> Iterator[bytes]:
    with path.open("rb") as fh:
        fh.seek(start)
        remaining = end - start + 1
        while remaining > 0:
            data = fh.read(min(chunk, remaining))
            if not data:
                return
            remaining -= len(data)
            yield data
