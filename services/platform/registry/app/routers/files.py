"""Static pack files: the public route (client files only) and the internal route (server files too)."""
from __future__ import annotations

import gzip
from typing import Any

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse

from ..auth import download_class, require_service_token
from ..errors import ProblemError, problem_response
from ..httputil import (
    UNSATISFIABLE,
    content_type_for,
    etag_matches,
    if_range_allows,
    iter_file,
    parse_range,
    strong_etag,
)
from ..storage import Storage, StoredPack, safe_relative_path

router = APIRouter()
PUBLIC_CACHE = "public, max-age=31536000, immutable"
RESTRICTED_CACHE = "private, max-age=31536000, immutable"  # only the person who was allowed may keep a copy
INTERNAL_CACHE = "private, no-store"


def _not_found() -> ProblemError:
    return ProblemError(404, "not_found", "No such file in this pack.")


def _locate(storage: Storage, chapter_id: str, version: str, file_path: str, internal: bool,
            class_code: str | None) -> tuple[StoredPack, str]:
    """Resolve the request to (pack, sha256 of the file) or raise 404. The public route never reveals server files."""
    if not version.isdigit() or int(version) < 1 or not safe_relative_path(file_path):
        raise _not_found()
    pack = storage.read_pack(chapter_id, int(version), class_code)
    if pack is None:
        raise _not_found()
    if file_path == "manifest.json":
        return pack, pack.manifest_sha256
    entry: dict[str, Any] | None = pack.files.get(file_path)
    if entry is None or (entry["role"] == "server" and not internal):
        raise _not_found()
    return pack, entry["sha256"]


def _restricted(pack: StoredPack, file_path: str) -> bool:
    """Every file of a pack that may not be passed on, except its manifest: the app reads the licence there."""
    return file_path != "manifest.json" and pack.manifest.get("license", {}).get("redistributable") is False


def _check_member(request: Request, pack: StoredPack) -> None:
    """A restricted pack is only for members of a class that has it. This says nothing about the right to use the book."""
    code = download_class(request)
    allowed = False
    if code and pack.class_code:
        allowed = code == pack.class_code
    elif code:  # layout v1: the pack is shared by chapterId, so the token's class must list this very pack
        index = request.app.state.storage.read_class(code) or {}
        allowed = any(c.get("manifestUrl") == pack.manifest_url for c in index.get("chapters", []))
    if not allowed:
        raise ProblemError(401, "unauthorized", "This chapter is only for students of its class. Sign in to download it.",
                           headers={"WWW-Authenticate": "Bearer"})


def serve(request: Request, chapter_id: str, version: str, file_path: str, *, internal: bool,
          class_code: str | None = None) -> Response:
    pack, sha = _locate(request.app.state.storage, chapter_id, version, file_path, internal, class_code)
    restricted = not internal and _restricted(pack, file_path)
    if restricted:
        _check_member(request, pack)
    target = pack.directory / file_path
    if not target.is_file():
        raise _not_found()
    size = target.stat().st_size
    etag = strong_etag(sha)
    headers = {"ETag": etag, "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff",
               "Cache-Control": INTERNAL_CACHE if internal else RESTRICTED_CACHE if restricted else PUBLIC_CACHE}
    content_type = "application/octet-stream" if internal else content_type_for(file_path)  # as the contract says
    if content_type == "image/svg+xml":
        headers["Content-Security-Policy"] = "sandbox"
    if etag_matches(request.headers.get("if-none-match"), etag):
        return Response(status_code=304, headers=headers)

    start, end, status = 0, size - 1, 200
    wanted = parse_range(request.headers.get("range"), size) if if_range_allows(request.headers.get("if-range"), etag) else None
    if wanted == UNSATISFIABLE:
        return problem_response(416, "validation_failed", "The requested range cannot be served.",
                                instance=request.url.path, headers={**headers, "Content-Range": f"bytes */{size}"})
    if isinstance(wanted, tuple):
        start, end = wanted
        status = 206
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"

    if (content_type == "application/json" and status == 200
            and "gzip" in request.headers.get("accept-encoding", "")):
        packed = gzip.compress(target.read_bytes(), mtime=0)
        if len(packed) < size:
            headers.update({"Content-Encoding": "gzip", "Vary": "Accept-Encoding", "Content-Length": str(len(packed))})
            return Response(None if request.method == "HEAD" else packed, media_type=content_type, headers=headers)

    headers["Content-Length"] = str(end - start + 1)
    if request.method == "HEAD":
        return Response(status_code=status, media_type=content_type, headers=headers)
    return StreamingResponse(iter_file(target, start, end), status_code=status, media_type=content_type, headers=headers)


@router.api_route("/packs/{chapter_id}/{version}/{file_path:path}", methods=["GET", "HEAD"])
def get_pack_file(chapter_id: str, version: str, file_path: str, request: Request) -> Response:
    return serve(request, chapter_id, version, file_path, internal=False)


@router.api_route("/internal/packs/{chapter_id}/{version}/{file_path:path}", methods=["GET", "HEAD"],
                  dependencies=[Depends(require_service_token)])
def get_internal_pack_file(chapter_id: str, version: str, file_path: str, request: Request) -> Response:
    return serve(request, chapter_id, version, file_path, internal=True)


@router.api_route("/class-packs/{class_code}/{chapter_id}/{version}/{file_path:path}", methods=["GET", "HEAD"])
def get_class_pack_file(class_code: str, chapter_id: str, version: str, file_path: str, request: Request) -> Response:
    return serve(request, chapter_id, version, file_path, internal=False, class_code=class_code)


@router.api_route("/internal/class-packs/{class_code}/{chapter_id}/{version}/{file_path:path}", methods=["GET", "HEAD"],
                  dependencies=[Depends(require_service_token)])
def get_internal_class_pack_file(class_code: str, chapter_id: str, version: str, file_path: str, request: Request) -> Response:
    return serve(request, chapter_id, version, file_path, internal=True, class_code=class_code)
