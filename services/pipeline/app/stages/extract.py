"""Stage extract: source -> ordered blocks (text, equation, figure), page images for P4, OCR when needed."""
import io
import re
import shutil
from collections.abc import Callable
from pathlib import Path

import pymupdf

from app.llm import prompts
from app.llm.adapter import LlmProvider
from app.llm.schemas import OcrOut, PageOut
from app.util.nfc import clean_extracted, nfc
from app.util.pdf import PDF_LOCK

MIN_CHARS_PER_PAGE = 40
MATH_OPS = set("=→⇌∑∫√≈≤≥×÷±")
FIGURE_MIN_AREA = 3600  # square points; skips tiny icons
SLIVER = 40  # points; a picture narrower or shorter than this is part of the design, not an illustration
BACKGROUND = 0.9  # share of the page above which a picture is the page's background
_PLAIN_WORD = re.compile(r"^[a-z]{2,}[.,;:]?$")


def sniff_kind(data: bytes, filename: str, content_type: str | None) -> str | None:
    """Return pdf, png, jpg or txt by content (magic bytes first), or None when unsupported."""
    if data[:5] == b"%PDF-":
        return "pdf"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    name = filename.lower()
    if name.endswith(".txt") or (content_type or "").split(";")[0].strip() == "text/plain":
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            return None
        return "txt" if "\x00" not in text else None
    return None


def inspect_pdf(path: Path) -> tuple[int, int, int]:
    """Return (pages, extracted characters, suspicious characters)."""
    with PDF_LOCK, pymupdf.open(path) as doc:
        text = "".join(page.get_text() for page in doc)
        suspicious = sum(1 for c in text if c == "\ufffd" or "\ue000" <= c <= "\uf8ff")
        return doc.page_count, len("".join(text.split())), suspicious


def decoration(doc: "pymupdf.Document") -> set[bytes]:
    """Pictures that come back on most pages of the file: watermarks, borders, logos."""
    seen: dict[bytes, int] = {}
    for sheet in doc:
        for digest in {image["digest"] for image in sheet.get_image_info(hashes=True)}:
            seen[digest] = seen.get(digest, 0) + 1
    return {digest for digest, pages in seen.items() if pages >= 3 and pages > doc.page_count / 2}


def is_illustration(image: dict, bounds: "pymupdf.Rect", repeated) -> bool:
    """A picture a student should see: not an icon, a sliver, the page's background or something on most pages."""
    rect = pymupdf.Rect(image["bbox"])
    area = rect.width * rect.height
    return (area >= FIGURE_MIN_AREA and min(rect.width, rect.height) >= SLIVER and image.get("digest") not in repeated
            and area < BACKGROUND * bounds.width * bounds.height)


_NUMBER = re.compile(r"^\d{1,3}$")


def printed_page_numbers(doc: "pymupdf.Document") -> list[str]:
    """The number printed on each page, found in the top or bottom margin and agreed by most pages.

    A book chapter rarely starts at page 1. Only the difference between the printed number and the position in the file
    that most pages share is believed; without one, the position is used.
    """
    offsets: dict[int, int] = {}
    for n, sheet in enumerate(doc, start=1):
        height = sheet.rect.height
        found = set()
        for _x0, y0, _x1, y1, text, *_ in sheet.get_text("blocks"):
            if y0 > height * 0.1 and y1 < height * 0.9:
                continue
            words = text.split()
            for word in words[:1] + words[-1:]:
                if _NUMBER.match(word):
                    found.add(int(word) - n)
        for offset in found:
            offsets[offset] = offsets.get(offset, 0) + 1
    offset, votes = max(offsets.items(), key=lambda kv: (kv[1], -abs(kv[0])), default=(0, 0))
    if votes < max(2, doc.page_count / 3):
        offset = 0
    return [str(n + offset) if n + offset >= 1 else str(n) for n in range(1, doc.page_count + 1)]


def looks_like_equation(text: str) -> bool:
    t = text.strip()
    if not t or len(t) > 140 or not any(c in MATH_OPS for c in t):
        return False
    plain_words = sum(1 for tok in t.split() if _PLAIN_WORD.match(tok))
    return plain_words <= 1 and not re.search(r"[.!?]\s+[A-Z]", t)


def _block_text(block: dict) -> tuple[str, float]:
    lines, sizes = [], {}
    for line in block["lines"]:
        text = "".join(span["text"] for span in line["spans"])
        for span in line["spans"]:
            sizes[round(span["size"], 1)] = sizes.get(round(span["size"], 1), 0) + len(span["text"])
        lines.append(text.rstrip())
    joined = ""
    for line in lines:
        joined = joined[:-1] + line.lstrip() if joined.endswith("-") and line[:1].islower() else f"{joined} {line}"
    return clean_extracted(joined), (max(sizes, key=sizes.get) if sizes else 0.0)


def _ocr_text(png: bytes, provider: LlmProvider) -> str:
    if shutil.which("tesseract"):
        try:
            import pytesseract
            from PIL import Image
            return pytesseract.image_to_string(Image.open(io.BytesIO(png)), lang="eng")
        except ImportError:
            pass
    system, prompt = prompts.render("ocr_page", "en", {})
    return provider.generate_json(task="ocr_page", tier="hard", system=system, prompt=prompt,
                                  schema=OcrOut, images=[png]).text


def _blocks_from_plain(text: str, page: int, ocr: bool) -> list[dict]:
    out = []
    for chunk in re.split(r"\n\s*\n", text):
        cleaned = clean_extracted(chunk)
        if cleaned:
            out.append({"page": page, "text": cleaned, "size": 11.0, "kind": "text", "ocr": ocr})
    return out


def _text_source_blocks(text: str) -> list[dict]:
    out = []
    for chunk in re.split(r"\n\s*\n", text.replace("\r\n", "\n")):
        first = chunk.strip().splitlines()[0] if chunk.strip() else ""
        level = 1 if first.startswith("# ") else 2 if first.startswith("## ") else None
        body = clean_extracted(chunk.strip().lstrip("#").strip() if level else chunk)
        if body:
            out.append({"page": 1, "text": body, "size": 11.0, "kind": "text", "heading": level, "ocr": False})
    return out


def _describe_page(provider: LlmProvider, language: str, png: bytes, equations: list[dict], figures: list[dict]) -> PageOut:
    data = {"equations": [{"ref": e["ref"], "text": e["raw"]} for e in equations],
            "figures": [{"ref": f["ref"], "caption": f.get("caption", ""), "page": f["page"]} for f in figures]}
    system, prompt = prompts.render("figures", language, data)
    return provider.generate_json(task="figures", tier="hard", system=system, prompt=prompt, schema=PageOut,
                                  images=[png], thinking="high")


def extract(provider: LlmProvider, src_dir: Path, meta: dict, language: str, media_dir: Path,
            tick: Callable[[float], None] = lambda f: None, describe: bool = True) -> dict:
    """Return {"blocks", "equations", "figures", "pages"}; figure PNGs are written to media_dir.

    With describe off, equations and figures are not described here: the page-by-page stage does it in its own call.
    """
    kind = meta["kind"]
    if kind == "txt":
        text = (src_dir / "original.txt").read_bytes().decode("utf-8-sig")
        return {"blocks": _text_source_blocks(text), "equations": [], "figures": [], "pages": 1}
    if kind in ("png", "jpg"):
        png = (src_dir / f"original.{kind}").read_bytes()
        return {"blocks": _blocks_from_plain(_ocr_text(png, provider), 1, True), "equations": [], "figures": [], "pages": 1}

    blocks: list[dict] = []
    equations: list[dict] = []
    figures: list[dict] = []
    with PDF_LOCK:
        doc = pymupdf.open(src_dir / "original.pdf")
        repeated = decoration(doc)
        labels = printed_page_numbers(doc)
    try:
        for index in range(1, doc.page_count + 1):
            tick(index / doc.page_count)
            with PDF_LOCK:
                page = doc[index - 1]
            page_eq, page_fig = _extract_page(page, index, blocks, equations, figures, media_dir, provider, repeated)
            if describe and (page_eq or page_fig):
                with PDF_LOCK:
                    png = page.get_pixmap(dpi=110).tobytes("png")
                _apply_description(_describe_page(provider, language, png, page_eq, page_fig), page_eq, page_fig)
    finally:
        with PDF_LOCK:
            doc.close()
    return {"blocks": blocks, "equations": equations, "figures": figures, "pages": meta["pages"], "labels": labels}


def _extract_page(page, index: int, blocks: list, equations: list, figures: list, media_dir: Path, provider,
                  repeated: set[bytes]):
    page_eq: list[dict] = []
    page_fig: list[dict] = []
    with PDF_LOCK:
        raw = page.get_text("dict")["blocks"]
    page_chars = sum(len(_block_text(b)[0]) for b in raw if b["type"] == 0)
    if page_chars < MIN_CHARS_PER_PAGE:  # scanned page: OCR the whole page image
        with PDF_LOCK:
            scan = page.get_pixmap(dpi=200).tobytes("png")
        blocks.extend(_blocks_from_plain(_ocr_text(scan, provider), index, True))
        return page_eq, page_fig
    with PDF_LOCK:
        wanted = [pymupdf.Rect(i["bbox"]) for i in page.get_image_info(hashes=True) if is_illustration(i, page.rect, repeated)]
    for b in raw:
        if b["type"] == 1:
            rect = pymupdf.Rect(b["bbox"])
            if not any(max(abs(a - z) for a, z in zip(rect, w, strict=True)) < 1 for w in wanted):
                continue
            ref = f"figure-{len(figures) + 1}"
            media_dir.mkdir(parents=True, exist_ok=True)
            with PDF_LOCK:
                (media_dir / f"{ref}.png").write_bytes(page.get_pixmap(clip=rect, dpi=150).tobytes("png"))
            fig = {"ref": ref, "file": f"media/{ref}.png", "page": index, "caption": ""}
            figures.append(fig)
            page_fig.append(fig)
            blocks.append({"page": index, "text": "", "size": 0.0, "kind": "figure", "ref": ref, "y0": b["bbox"][1],
                           "y1": b["bbox"][3], "ocr": False})
            continue
        text, size = _block_text(b)
        if not text:
            continue
        if _NUMBER.match(text) and (b["bbox"][1] < page.rect.height * 0.1 or b["bbox"][3] > page.rect.height * 0.9):
            continue  # the printed page number: it is the page's label, not part of the text
        entry = {"page": index, "text": text, "size": size, "kind": "text", "y0": b["bbox"][1], "y1": b["bbox"][3], "ocr": False}
        if looks_like_equation(text):
            ref = f"equation-{len(equations) + 1}"
            eq = {"ref": ref, "raw": text, "page": index}
            equations.append(eq)
            page_eq.append(eq)
            entry.update(kind="equation", ref=ref)
        blocks.append(entry)
    return page_eq, page_fig


def _apply_description(out: PageOut, page_eq: list[dict], page_fig: list[dict]) -> None:
    by_ref = {e.ref: e for e in out.equations}
    for eq in page_eq:
        got = by_ref.get(eq["ref"])
        if got:
            eq.update(latex=nfc(got.latex), mathml=got.mathml, spoken=[nfc(s) for s in got.spoken if s.strip()],
                      issue=got.issue)
    figs = {f.ref: f for f in out.figures}
    for fig in page_fig:
        got = figs.get(fig["ref"])
        if got:
            alt = nfc(got.alt.strip())
            fig.update(alt=alt if len(alt) <= 125 else alt[:124].rstrip() + "…",
                       longDescription=nfc(got.longDescription.strip()), issue=got.issue)
