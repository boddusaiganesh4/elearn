"""Stage pages: every page of the book becomes Explain, Short or Skip, in English a student understands.

The explanation takes the place of the book's sentences (it is then translated like any other text); the book's own words
stay visible as a picture of the page. Each page is one model call, and the result is checked against the page's own text.
"""
import re
from collections.abc import Callable
from pathlib import Path

import pymupdf

from app.llm import prompts
from app.llm.adapter import InvalidOutput, LlmProvider
from app.llm.schemas import PageExplainOut
from app.stages.extract import _apply_description
from app.stages.segment import _body_size, _merge
from app.util.nfc import nfc
from app.util.pdf import PDF_LOCK

MODES = ("explain", "short", "skip")
PAGE_WIDTH = 900  # pixels, as in the teacher's preview: about 150 KB a page
JPEG_QUALITY = 75
TITLE_MAX = 100
_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
_WORD = re.compile(r"[a-z]{5,}")


def render_pages(src_dir: Path, meta: dict, media_dir: Path) -> list[str]:
    """One JPEG per page in media/, which installed apps already accept. Returns the pack paths."""
    kind = meta["kind"]
    media_dir.mkdir(parents=True, exist_ok=True)
    out = []
    with PDF_LOCK, pymupdf.open(src_dir / f"original.{kind}") as doc:
        for n, sheet in enumerate(doc, start=1):
            zoom = PAGE_WIDTH / max(sheet.rect.width, 1)
            if kind != "pdf":
                zoom = min(zoom, 1.0)  # a photo is never enlarged
            pix = sheet.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
            name = f"page-{n:03d}.jpg"
            (media_dir / name).write_bytes(pix.tobytes("jpeg", jpg_quality=JPEG_QUALITY))
            out.append(f"media/{name}")
    return out


def page_material(extracted: dict, number: int) -> list[dict]:
    """What was read on one page, in reading order: text and heading blocks, and the places of pictures and equations."""
    blocks = extracted["blocks"]
    body = _body_size(blocks)
    levels = sorted({b["size"] for b in blocks if b["kind"] == "text" and b["size"] >= body * 1.15}, reverse=True)
    out = []
    for b in _merge([b for b in blocks if b["page"] == number], body, levels):  # lines of one paragraph are one block
        if b["kind"] == "figure":
            out.append({"kind": "figure", "ref": b["ref"]})
        elif b["kind"] == "equation":
            out.append({"kind": "equation", "ref": b["ref"], "text": b["text"]})
        else:
            out.append({"kind": "heading" if b["headingLevel"] else "text", "text": b["text"]})
    return out


def _checker(forced: str | None) -> Callable[[PageExplainOut], None]:
    def check(out: PageExplainOut) -> None:
        if out.mode not in MODES:
            raise ValueError(f"mode must be one of {', '.join(MODES)}")
        if forced and out.mode != forced:
            raise ValueError(f"mode must be {forced}")
        if out.mode != "skip" and not any(b.text.strip() for b in out.blocks):
            raise ValueError("an explain or short page needs at least one block with text")
    return check


def _clean(text: str) -> str:
    return nfc(" ".join((text or "").split()))


def _title(text: str, material: list[dict], label: str) -> str:
    text = _clean(text) or next((m["text"] for m in material if m["kind"] == "heading"), f"Page {label}")
    return text if len(text) <= TITLE_MAX else text[: TITLE_MAX - 1].rstrip() + "…"


def grounding(page_text: str, explained: str) -> list[str]:
    """What in an explanation may not come from the page. Plain code: it spends no quota and says why."""
    if len(page_text.split()) < 8:
        return ["Almost no text could be read on this page, so compare the explanation with the page picture."]
    numbers = lambda t: {m.replace(",", "") for m in _NUMBER.findall(t)}  # noqa: E731
    stems = lambda t: {w[:5] for w in _WORD.findall(t.lower())}  # noqa: E731
    out = []
    new = numbers(explained) - numbers(page_text)
    if new:
        out.append(f"The explanation has numbers that are not on the page: {', '.join(sorted(new)[:8])}.")
    words = stems(explained)
    if len(words) >= 8 and len(words & stems(page_text)) / len(words) < 0.4:
        out.append("Many words in this explanation are not on the page. Check that it says only what the page says.")
    return out


def explain_page(provider: LlmProvider, language: str, extracted: dict, number: int, label: str, png: bytes,
                 mode: str | None = None) -> dict:
    """One page -> {"title", "mode", "reason", "blocks", "notes"}; blocks are what stage ids reads.

    Pictures and equations of the page are described on the way (their entries in `extracted` are filled in).
    """
    material = page_material(extracted, number)
    figures = {f["ref"]: f for f in extracted["figures"] if f["page"] == number}
    equations = {e["ref"]: e for e in extracted["equations"] if e["page"] == number}
    ocr = any(b.get("ocr") for b in extracted["blocks"] if b["page"] == number)
    base = {"page": number, "size": 11.0, "ocr": ocr}
    page_text = " ".join(m.get("text", "") for m in material)

    if mode == "skip":
        return {"title": _title("", material, label), "mode": "skip", "reason": "Skipped by the teacher.", "blocks": [], "notes": []}

    data = {"page": number, "blocks": material, **({"mode": mode} if mode else {})}
    system, prompt = prompts.render("explain_page", language, data)
    try:
        out = provider.generate_json(task="explain_page", tier="hard", system=system, prompt=prompt, schema=PageExplainOut,
                                     images=[] if provider.name == "local" else [png], check=_checker(mode))
    except InvalidOutput:
        own = [base | {"kind": "text", "text": m["text"]} | ({"heading": 2} if m["kind"] == "heading" else {})
               for m in material if m["kind"] in ("text", "heading")]
        return {"title": _title("", material, label), "mode": mode or ("explain" if own else "skip"), "reason": "", "blocks": own,
                "notes": ["The AI could not explain this page, so the book's own words were kept. Please check it."]}

    _apply_description(out, list(equations.values()), list(figures.values()))
    blocks: list[dict] = []
    used: set[str] = set()
    for b in out.blocks if out.mode != "skip" else []:
        text = _clean(b.text)
        if b.kind == "figure":
            if b.ref in figures and b.ref not in used:
                used.add(b.ref)
                blocks.append(base | {"kind": "figure", "ref": b.ref, "text": text, "explained": True})
        elif b.kind == "equation":
            if b.ref in equations and b.ref not in used:
                used.add(b.ref)
                blocks.append(base | {"kind": "equation", "ref": b.ref, "text": equations[b.ref]["raw"]})
        elif text:
            extra = {"heading": 2} if b.kind == "heading" else {"list": True} if b.kind == "list_item" else {}
            blocks.append(base | {"kind": "text", "text": text} | extra)
    if out.mode == "explain":  # a formula must not be lost because the model left it out
        blocks += [base | {"kind": "equation", "ref": ref, "text": e["raw"]} for ref, e in equations.items() if ref not in used]
    explained = " ".join(b["text"] for b in blocks if b["kind"] != "equation")
    return {"title": _title(out.title, material, label), "mode": out.mode, "reason": _clean(out.reason)[:200] if out.mode != "explain" else "",
            "blocks": blocks, "notes": grounding(page_text, explained) if blocks else []}


def run_pages(provider: LlmProvider, language: str, extracted: dict, src_dir: Path, meta: dict, media_dir: Path,
              tick: Callable[[float], None] = lambda f: None) -> dict:
    """The extracted material rewritten page by page, plus the pages themselves and the checks to show the teacher."""
    images = render_pages(src_dir, meta, media_dir)
    labels = extracted.get("labels") or []
    blocks: list[dict] = []
    pages: list[dict] = []
    notes: list[dict] = []
    for number, image in enumerate(images, start=1):
        label = labels[number - 1] if number <= len(labels) else str(number)
        png = (media_dir / Path(image).name).read_bytes()
        made = explain_page(provider, language, extracted, number, label, png)
        blocks += made["blocks"]
        pages.append({"n": number, "label": label, "title": made["title"], "mode": made["mode"], "reason": made["reason"], "image": image})
        notes += [{"n": number, "message": message} for message in made["notes"]]
        tick(number / len(images))
    return {"blocks": blocks, "equations": extracted["equations"], "figures": extracted["figures"], "pages": pages, "notes": notes}


def add_page_flags(flags, content: dict, notes: list[dict]) -> None:
    """page_check flags sit on the first paragraph of their page, so the studio can jump there."""
    labels = {p["n"]: p["label"] for p in content.get("pages", [])}
    for note in notes:
        first = next((p["id"] for p in content["paragraphs"] if p.get("page") == note["n"]), None)
        flags.add("page_check", f"Page {labels.get(note['n'], note['n'])}: {note['message']}", paragraph_id=first)
