"""Safe unzip and pack validation (runs tools/validate_pack.py as a subprocess, as the brief requires)."""
from __future__ import annotations

import logging
import re
import shutil
import stat
import subprocess
import sys
import zipfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from .errors import ProblemError
from .obs import log
from .storage import safe_relative_path

VALIDATOR_TIMEOUT_SECONDS = 120
MAX_REPORTED_ERRORS = 50
HASH_PROBLEMS = ("hash mismatch", "size mismatch", "contenthash")
PATH_HINT = re.compile(r"((?:manifest|content|glossary|study|mindmap|qa|audio|embeddings)\.json|audio/\S+|media/\S+)")


@dataclass(frozen=True)
class ValidationFailure:
    code: str  # hash_mismatch | schema_mismatch
    errors: list[dict[str, str]]


def _unsafe(info: zipfile.ZipInfo) -> str | None:
    name = info.filename
    if not safe_relative_path(name.rstrip("/")) or PurePosixPath(name).is_absolute():
        return f"unsafe zip entry: {name!r}"
    if ":" in name.split("/")[0]:
        return f"unsafe zip entry (drive or scheme): {name!r}"
    if stat.S_ISLNK(info.external_attr >> 16):
        return f"symlinks are not allowed: {name!r}"
    return None


def extract_zip(zip_path: Path, destination: Path, max_bytes: int) -> None:
    """Extract a pack zip. Rejects '..', absolute paths, symlinks, duplicate names and zip bombs."""
    try:
        archive = zipfile.ZipFile(zip_path)
    except zipfile.BadZipFile as exc:
        raise ProblemError(422, "validation_failed", "The body is not a valid zip file.") from exc
    with archive:
        infos = archive.infolist()
        names = [i.filename for i in infos]
        if len(set(names)) != len(names):
            raise ProblemError(422, "schema_mismatch", "The zip contains duplicate entry names.")
        for info in infos:
            problem = _unsafe(info)
            if problem:
                raise ProblemError(422, "schema_mismatch", problem, errors=[{"path": info.filename, "message": problem}])
        if sum(i.file_size for i in infos) > max_bytes:
            raise ProblemError(413, "payload_too_large", "The unpacked pack is larger than MAX_PACK_MB.")
        destination.mkdir(parents=True)
        written = 0
        for info in infos:
            target = destination / info.filename
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(info) as src, target.open("wb") as dst:
                while chunk := src.read(1 << 20):
                    written += len(chunk)
                    if written > max_bytes:  # the header can lie about file_size
                        raise ProblemError(413, "payload_too_large", "The unpacked pack is larger than MAX_PACK_MB.")
                    dst.write(chunk)


def _error_entry(line: str) -> dict[str, str]:
    hint = PATH_HINT.search(line)
    return {"path": hint.group(1) if hint else "(pack)", "message": line}


def run_validator(pack_dir: Path, repo_root: Path, strict: bool) -> ValidationFailure | None:
    """None when the pack is valid; otherwise the failure class and the validator's own messages."""
    script = repo_root / "tools" / "validate_pack.py"
    command = [sys.executable, str(script), str(pack_dir)] + (["--strict"] if strict else [])
    try:
        done = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", timeout=VALIDATOR_TIMEOUT_SECONDS,
                              env={"PYTHONIOENCODING": "utf-8", "PATH": "/usr/bin:/bin"}, check=False)
    except subprocess.TimeoutExpired as exc:
        raise ProblemError(500, "internal_error", "Pack validation timed out.") from exc
    if done.returncode == 0:
        return None
    lines = [ln[len("ERROR "):].strip() for ln in done.stdout.splitlines() if ln.startswith("ERROR ")]
    if done.returncode != 1:
        log(logging.ERROR, "validator crashed", returncode=done.returncode)
        raise ProblemError(500, "internal_error", "Pack validation could not run.")
    if not lines:  # the validator raised (for example on unreadable JSON) instead of reporting
        tail = (done.stderr.strip().splitlines() or ["validator failed"])[-1]
        lines = [f"validator failed: {tail}"]
    code = "hash_mismatch" if any(h in ln.lower() for ln in lines for h in HASH_PROBLEMS) else "schema_mismatch"
    return ValidationFailure(code, [_error_entry(ln) for ln in lines[:MAX_REPORTED_ERRORS]])


def discard(path: Path) -> None:
    shutil.rmtree(path, ignore_errors=True)
