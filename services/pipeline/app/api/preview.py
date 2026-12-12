"""What a source file looks like, page by page, for the teacher watching a draft being made."""
import re

import pymupdf
from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse

from app.errors import ProblemError
from app.jobs.store import read_json, write_json
from app.stages.extract import FIGURE_MIN_AREA, MIN_CHARS_PER_PAGE, _block_text, looks_like_equation
from app.util.pdf import PDF_LOCK

router = APIRouter()
PREVIEW_WIDTH = 900  # pixels; sharp enough for the page viewer, about 100 KB as JPEG
MAX_BLOCKS = 60
EXCERPT = 90
SLIVER = 40  # points; a picture narrower or shorter than this is part of the design, not an illustration
BACKGROUND = 0.9  # share of the page above which a picture is the page's background


def _source(request: Request, source_id: str) -> tuple[dict, object]:
    store = request.app.state.store
    directory = store.source_dir(source_id) if store.safe_id(source_id) else None
    meta = read_json(directory / "meta.json") if directory else None
    if meta is None:
        raise ProblemError("not_found", f"source {source_id} does not exist")
    return meta, directory


def _page_or_404(meta: dict, page: int) -> None:
    if meta["kind"] == "txt":
        raise ProblemError("not_found", "a text source has no page pictures")
    if not 1 <= page <= meta["pages"]:
        raise ProblemError("not_found", f"the source has {meta['pages']} page(s)")


@router.get("/v1/sources/{source_id}")
def source_info(source_id: str, request: Request) -> dict:
    meta, directory = _source(request, source_id)
    original = directory / f"original.{meta['kind']}"
    return {"sourceId": source_id, "filename": meta["filename"], "pages": meta["pages"], "needsOcr": meta["needsOcr"],
            "kind": meta["kind"], "bytes": original.stat().st_size}


@router.get("/v1/sources/{source_id}/pages/{page}")
def page_picture(source_id: str, page: int, request: Request) -> FileResponse:
    meta, directory = _source(request, source_id)
    _page_or_404(meta, page)
    if meta["kind"] in ("png", "jpg"):
        return FileResponse(directory / f"original.{meta['kind']}", media_type="image/png" if meta["kind"] == "png" else "image/jpeg")
    cached = directory / "preview" / f"page-{page}.jpg"
    with PDF_LOCK:
        if not cached.is_file():
            cached.parent.mkdir(exist_ok=True)
            with pymupdf.open(directory / "original.pdf") as doc:
                sheet = doc[page - 1]
                zoom = PREVIEW_WIDTH / max(sheet.rect.width, 1)
                pix = sheet.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
                cached.write_bytes(pix.tobytes("jpeg", jpg_quality=78))
    return FileResponse(cached, media_type="image/jpeg")


def decoration(doc: "pymupdf.Document") -> set[bytes]:
    """Pictures that come back on most pages of the file: watermarks, borders, logos."""
    seen: dict[bytes, int] = {}
    for sheet in doc:
        for digest in {image["digest"] for image in sheet.get_image_info(hashes=True)}:
            seen[digest] = seen.get(digest, 0) + 1
    return {digest for digest, pages in seen.items() if pages >= 3 and pages > doc.page_count / 2}


def page_layout(sheet: "pymupdf.Page", number: int, repeated: frozenset[bytes] | set[bytes] = frozenset()) -> dict:
    """The text and illustrations on a page, as fractions of the page (x, y, width, height), decoration left out."""
    raw = sheet.get_text("dict")["blocks"]
    bounds = sheet.rect
    texts = [(b, *_block_text(b)) for b in raw if b["type"] == 0]
    scanned = sum(len(t) for _, t, _ in texts) < MIN_CHARS_PER_PAGE
    sizes: dict[float, int] = {}
    for _, text, size in texts:
        sizes[size] = sizes.get(size, 0) + len(text)
    body = max(sizes, key=sizes.get) if sizes else 0.0

    blocks: list[dict] = []

    def add(kind: str, bbox, text: str = "") -> None:
        r = (pymupdf.Rect(bbox) * sheet.rotation_matrix) & bounds
        if r.is_empty or len(blocks) >= MAX_BLOCKS:
            return
        box = [(r.x0 - bounds.x0) / bounds.width, (r.y0 - bounds.y0) / bounds.height, r.width / bounds.width, r.height / bounds.height]
        entry = {"kind": kind, "box": [round(min(max(v, 0.0), 1.0), 4) for v in box]}
        if text:
            entry["text"] = text if len(text) <= EXCERPT else text[: EXCERPT - 1].rstrip() + "…"
        blocks.append(entry)

    if not scanned:  # a scanned page has no blocks of its own: it is read as one picture
        for image in sheet.get_image_info(hashes=True):
            rect = pymupdf.Rect(image["bbox"])
            area = rect.width * rect.height
            if (area >= FIGURE_MIN_AREA and min(rect.width, rect.height) >= SLIVER and image["digest"] not in repeated
                    and area < BACKGROUND * bounds.width * bounds.height):
                add("figure", image["bbox"])
        for b, text, size in texts:
            if not re.sub(r"\W", "", text):
                continue
            kind = "equation" if looks_like_equation(text) else "heading" if body and size > body * 1.15 else "text"
            add(kind, b["bbox"], text)
    blocks.sort(key=lambda b: (b["box"][1], b["box"][0]))  # reading order, top to bottom
    return {"page": number, "width": round(bounds.width), "height": round(bounds.height), "scanned": scanned, "blocks": blocks}


@router.get("/v1/sources/{source_id}/pages/{page}/layout")
def layout(source_id: str, page: int, request: Request) -> JSONResponse:
    meta, directory = _source(request, source_id)
    _page_or_404(meta, page)
    if meta["kind"] != "pdf":
        return JSONResponse({"page": 1, "width": 1, "height": 1, "scanned": True, "blocks": []})
    cached = directory / "preview" / f"layout-{page}.json"
    with PDF_LOCK:
        found = read_json(cached)
        if found is None:
            cached.parent.mkdir(exist_ok=True)
            with pymupdf.open(directory / "original.pdf") as doc:
                found = page_layout(doc[page - 1], page, decoration(doc))
            write_json(cached, found)
    return JSONResponse(found)
