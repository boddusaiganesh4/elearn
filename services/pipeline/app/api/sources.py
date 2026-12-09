import gc
import re
import shutil

import pymupdf
from fastapi import APIRouter, File, Request, UploadFile
from fastapi.responses import JSONResponse

from app.errors import ProblemError
from app.jobs.store import write_json
from app.models import Source
from app.stages.extract import MIN_CHARS_PER_PAGE, inspect_pdf, sniff_kind
from app.util.ulid import new_ulid

router = APIRouter()
CHUNK = 1 << 20


def _safe_name(name: str | None) -> str:
    base = re.sub(r"[\x00-\x1f]", "", (name or "upload").replace("\\", "/").split("/")[-1]).strip()
    return base[:200] or "upload"


async def _read_limited(file: UploadFile, limit: int) -> bytes:
    data = bytearray()
    while chunk := await file.read(CHUNK):
        data += chunk
        if len(data) > limit:
            raise ProblemError("payload_too_large", f"the file is larger than the {limit // (1024 * 1024)} MB limit")
    return bytes(data)


def _inspect(kind: str, path) -> tuple[int, bool, bool]:
    """Return (pages, needsOcr, suspectedLegacyFont) or raise 415 for unreadable files."""
    if kind != "pdf":
        return 1, kind in ("png", "jpg"), False
    try:
        with pymupdf.open(path) as doc:
            if doc.needs_pass:
                raise ProblemError("unsupported_media", "the PDF is password protected; remove the password and upload again")
        pages, chars, suspicious = inspect_pdf(path)
    except ProblemError:
        raise
    except Exception as exc:  # noqa: BLE001  PyMuPDF raises several error types for broken files
        raise ProblemError("unsupported_media", "the file could not be read as a PDF") from exc
    if pages < 1:
        raise ProblemError("unsupported_media", "the PDF has no pages")
    return pages, chars / pages < MIN_CHARS_PER_PAGE, bool(chars) and suspicious / chars > 0.05


@router.post("/v1/sources", status_code=201)
async def upload_source(request: Request, file: UploadFile = File(...)) -> JSONResponse:
    settings, store = request.app.state.settings, request.app.state.store
    data = await _read_limited(file, settings.max_upload_bytes)
    filename = _safe_name(file.filename)
    kind = sniff_kind(data, filename, file.content_type)
    if kind is None or not data:
        raise ProblemError("unsupported_media", "upload a PDF, a PNG or JPG scan, or a UTF-8 .txt file")
    source_id = new_ulid()
    directory = store.source_dir(source_id)
    directory.mkdir(parents=True, exist_ok=True)
    original = directory / f"original.{kind}"
    original.write_bytes(data)
    try:
        pages, needs_ocr, legacy = _inspect(kind, original)
    except ProblemError:
        gc.collect()  # on Windows a PDF handle kept alive by the traceback blocks deleting the file
        shutil.rmtree(directory, ignore_errors=True)
        raise
    source = Source(source_id=source_id, filename=filename, pages=pages, needs_ocr=needs_ocr, suspected_legacy_font=legacy)
    body = source.model_dump(by_alias=True, exclude_none=True)
    write_json(directory / "meta.json", {**body, "kind": kind})
    return JSONResponse(body, status_code=201)

