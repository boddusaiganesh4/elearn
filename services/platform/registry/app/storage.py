"""File storage for classes and packs. Layout (see the architecture page, section 6):

    classes/{classCode}.json
    class-packs/{classCode}/{chapterId}/{version}/...  packs uploaded for one class (layout v2, plan 6.12)
    packs/{chapterId}/{version}/manifest.json and every file the manifest lists   (layout v1, still served)

Layout v2 lets two classes use the same chapterId: versions count per class and chapter. Class codes and chapter ids
live in separate trees, so a code such as 123456 (also a valid slug) or case-insensitive file systems cannot collide.

Everything is written to tmp/ first and moved into place with os.replace, so nobody ever sees a half-written pack.
"""
from __future__ import annotations

import contextlib
import hashlib
import json
import os
import re
import shutil
import tempfile
import threading
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

try:
    import fcntl
except ImportError:  # pragma: no cover - non-POSIX hosts fall back to the in-process lock only
    fcntl = None  # type: ignore[assignment]

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
CLASS_CODE_RE = re.compile(r"^[A-Z0-9]{6}$")


def is_slug(value: str) -> bool:
    return len(value) <= 64 and bool(SLUG_RE.fullmatch(value))


def is_class_code(value: str) -> bool:
    return bool(CLASS_CODE_RE.fullmatch(value))


def safe_relative_path(value: str) -> bool:
    """True for a plain relative path with no empty, '.' or '..' segments and no backslashes."""
    if not value or value.startswith("/") or "\\" in value or "\x00" in value:
        return False
    return all(seg not in ("", ".", "..") for seg in value.split("/"))


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def dump_json(doc: Any) -> bytes:
    return json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


@dataclass(frozen=True)
class StoredPack:
    chapter_id: str
    version: int
    manifest: dict[str, Any]
    manifest_sha256: str
    files: dict[str, dict[str, Any]]
    directory: Path
    class_code: str | None = None

    @property
    def client_bytes(self) -> int:
        return sum(f["bytes"] for f in self.files.values() if f["role"] == "client")

    @property
    def url_prefix(self) -> str:
        """Public URL of the pack folder, without a trailing slash."""
        if self.class_code:
            return f"/class-packs/{self.class_code}/{self.chapter_id}/{self.version}"
        return f"/packs/{self.chapter_id}/{self.version}"

    @property
    def manifest_url(self) -> str:
        return f"{self.url_prefix}/manifest.json"


class Storage:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.classes_dir = root / "classes"
        self.packs_dir = root / "packs"
        self.class_packs_dir = root / "class-packs"
        self.tmp_dir = root / "tmp"
        self._packs: dict[tuple[str | None, str, int], StoredPack] = {}
        self._thread_lock = threading.Lock()

    def init(self) -> None:
        self.classes_dir.mkdir(parents=True, exist_ok=True)
        self.packs_dir.mkdir(parents=True, exist_ok=True)
        self.class_packs_dir.mkdir(parents=True, exist_ok=True)
        shutil.rmtree(self.tmp_dir, ignore_errors=True)  # leftovers of interrupted uploads
        self.tmp_dir.mkdir(parents=True, exist_ok=True)

    @contextlib.contextmanager
    def write_lock(self) -> Iterator[None]:
        """Serialises every read-modify-write on classes and packs (threads and processes)."""
        with self._thread_lock, open(self.root / ".lock", "a+b") as fh:
            if fcntl:
                fcntl.flock(fh, fcntl.LOCK_EX)
            try:
                yield
            finally:
                if fcntl:
                    fcntl.flock(fh, fcntl.LOCK_UN)

    def new_tmp_dir(self) -> Path:
        return Path(tempfile.mkdtemp(dir=self.tmp_dir))

    # ---- packs -----------------------------------------------------------------------------------------
    def chapter_dir(self, chapter_id: str, class_code: str | None = None) -> Path:
        return self.class_packs_dir / class_code / chapter_id if class_code else self.packs_dir / chapter_id

    def pack_dir(self, chapter_id: str, version: int, class_code: str | None = None) -> Path:
        return self.chapter_dir(chapter_id, class_code) / str(version)

    def highest_version(self, chapter_id: str, class_code: str | None = None) -> int:
        chapter_dir = self.chapter_dir(chapter_id, class_code)
        if not chapter_dir.is_dir():
            return 0
        found = [int(p.name) for p in chapter_dir.iterdir() if p.name.isdigit() and p.is_dir()]
        return max(found, default=0)

    def read_pack(self, chapter_id: str, version: int, class_code: str | None = None) -> StoredPack | None:
        """Manifests never change once stored, so a parsed manifest is cached for the life of the process."""
        key = (class_code, chapter_id, version)
        if key in self._packs:
            return self._packs[key]
        if not is_slug(chapter_id) or (class_code is not None and not is_class_code(class_code)):
            return None
        directory = self.pack_dir(chapter_id, version, class_code)
        manifest_path = directory / "manifest.json"
        if not manifest_path.is_file():
            return None
        raw = manifest_path.read_bytes()
        manifest = json.loads(raw)
        pack = StoredPack(chapter_id, version, manifest, sha256_bytes(raw),
                          {f["path"]: f for f in manifest["files"]}, directory, class_code)
        self._packs[key] = pack
        return pack

    def publish_pack(self, extracted: Path, chapter_id: str, version: int, class_code: str | None = None) -> None:
        destination = self.pack_dir(chapter_id, version, class_code)
        destination.parent.mkdir(parents=True, exist_ok=True)
        os.replace(extracted, destination)

    def _versions(self, chapter_dir: Path) -> list[int]:
        return sorted(int(p.name) for p in chapter_dir.iterdir() if p.name.isdigit())

    def all_packs(self) -> Iterator[StoredPack]:
        """Every stored pack: layout v1 first, then layout v2 by class."""
        for chapter_dir in sorted(p for p in self.packs_dir.iterdir() if p.is_dir()):
            for version in self._versions(chapter_dir):
                pack = self.read_pack(chapter_dir.name, version)
                if pack:
                    yield pack
        if not self.class_packs_dir.is_dir():
            return
        for class_dir in sorted(p for p in self.class_packs_dir.iterdir() if p.is_dir()):
            for chapter_dir in sorted(p for p in class_dir.iterdir() if p.is_dir()):
                for version in self._versions(chapter_dir):
                    pack = self.read_pack(chapter_dir.name, version, class_dir.name)
                    if pack:
                        yield pack

    # ---- classes ---------------------------------------------------------------------------------------
    def read_class_bytes(self, class_code: str) -> bytes | None:
        path = self.classes_dir / f"{class_code}.json"
        return path.read_bytes() if is_class_code(class_code) and path.is_file() else None

    def read_class(self, class_code: str) -> dict[str, Any] | None:
        raw = self.read_class_bytes(class_code)
        return json.loads(raw) if raw is not None else None

    def write_class(self, class_code: str, doc: dict[str, Any]) -> bytes:
        payload = dump_json(doc)
        fd, tmp_name = tempfile.mkstemp(dir=self.tmp_dir, suffix=".json")
        with os.fdopen(fd, "wb") as fh:
            fh.write(payload)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp_name, self.classes_dir / f"{class_code}.json")
        return payload

    def all_class_codes(self) -> list[str]:
        return sorted(p.stem for p in self.classes_dir.glob("*.json"))

    def delete_class(self, class_code: str) -> bool:
        """Remove the class index. True when there was one. Call under write_lock(); class_code must be valid."""
        path = self.classes_dir / f"{class_code}.json"
        existed = path.is_file()
        path.unlink(missing_ok=True)
        return existed

    def delete_class_packs(self, class_code: str, chapter_id: str | None = None) -> None:
        """Remove the stored packs of one chapter of a class, or of every chapter. Layout v1 packs are shared between
        classes by chapterId and are never touched. Call under write_lock(); both names must already be validated."""
        target = self.chapter_dir(chapter_id, class_code) if chapter_id else self.class_packs_dir / class_code
        shutil.rmtree(target, ignore_errors=True)
        for key in [k for k in self._packs if k[0] == class_code and (chapter_id is None or k[1] == chapter_id)]:
            del self._packs[key]
