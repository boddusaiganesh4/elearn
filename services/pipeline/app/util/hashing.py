"""Hashing rules from Ref 04 (same behaviour as reference-snippets/content_hash.py)."""
import hashlib
from pathlib import Path


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def content_hash(files: list[dict]) -> str:
    """files: dicts with 'path' and 'sha256' (every file except manifest.json)."""
    h = hashlib.sha256()
    for f in sorted(files, key=lambda x: x["path"]):
        h.update(f"{f['path']}\n{f['sha256']}\n".encode())
    return h.hexdigest()
