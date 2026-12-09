"""POST /v1/packs: upload, validate and store a pack zip immutably."""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from ..auth import require_admin
from ..config import Settings
from ..errors import ProblemError
from ..obs import log
from ..storage import Storage, StoredPack
from ..validate import discard, extract_zip, run_validator

router = APIRouter()


def pack_info(pack: StoredPack) -> dict[str, Any]:
    return {"chapterId": pack.chapter_id, "version": pack.manifest["version"],
            "contentHash": pack.manifest["contentHash"], "clientBytes": pack.client_bytes,
            "manifestUrl": f"/packs/{pack.chapter_id}/{pack.manifest['version']}/manifest.json"}


def _read_manifest(directory: Path) -> dict[str, Any]:
    path = directory / "manifest.json"
    problem = "manifest.json is missing from the zip."
    if path.is_file():
        try:
            manifest = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(manifest, dict):
                return manifest
            problem = "manifest.json must be a JSON object."
        except ValueError:
            problem = "manifest.json is not valid JSON."
    raise ProblemError(422, "schema_mismatch", problem, errors=[{"path": "manifest.json", "message": problem}])


def ingest_pack(storage: Storage, settings: Settings, zip_path: Path, work: Path) -> tuple[dict[str, Any], bool]:
    """Extract, validate and store. Returns (PackInfo, created). Raises ProblemError for every rejection."""
    extracted = work / "pack"
    extract_zip(zip_path, extracted, settings.max_pack_bytes)
    _read_manifest(extracted)
    failure = run_validator(extracted, settings.repo_root, settings.strict)
    if failure:
        raise ProblemError(422, failure.code, "The pack was rejected; see errors for the validator output.",
                           errors=failure.errors)
    manifest = _read_manifest(extracted)  # now known to match manifest.schema.json
    chapter_id, version = manifest["chapterId"], manifest["version"]
    with storage.write_lock():
        highest = storage.highest_version(chapter_id)
        stored = storage.read_pack(chapter_id, version) if version <= highest else None
        if stored is not None:
            if stored.manifest["contentHash"] == manifest["contentHash"]:
                return pack_info(stored), False
            raise ProblemError(409, "conflict", f"{chapter_id} version {version} is already stored with a different contentHash.")
        if version != highest + 1:
            raise ProblemError(409, "conflict", f"Expected version {highest + 1} for {chapter_id}, got {version}.")
        storage.publish_pack(extracted, chapter_id, version)
        pack = storage.read_pack(chapter_id, version)
    assert pack is not None
    log(logging.INFO, "pack stored", chapterId=chapter_id, version=version, clientBytes=pack.client_bytes)
    return pack_info(pack), True


@router.post("/v1/packs", dependencies=[Depends(require_admin)])
async def upload_pack(request: Request) -> JSONResponse:
    settings: Settings = request.app.state.settings
    storage: Storage = request.app.state.storage
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > settings.max_pack_bytes:
        raise ProblemError(413, "payload_too_large", f"Packs may be at most {settings.max_pack_mb} MB.")
    work = storage.new_tmp_dir()
    try:
        zip_path = work / "upload.zip"
        received = 0
        with zip_path.open("wb") as out:
            async for chunk in request.stream():
                received += len(chunk)
                if received > settings.max_pack_bytes:
                    raise ProblemError(413, "payload_too_large", f"Packs may be at most {settings.max_pack_mb} MB.")
                out.write(chunk)
        if received == 0:
            raise ProblemError(422, "validation_failed", "The request body is empty; send the pack zip.")
        info, created = await run_in_threadpool(ingest_pack, storage, settings, zip_path, work)
    finally:
        await run_in_threadpool(discard, work)
    return JSONResponse(info, status_code=201 if created else 200)
