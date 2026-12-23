"""Stage ids: blocks -> paragraphs and sentences with permanent ids (p001, p001.s01)."""
import re
import statistics

from app.util.ids import paragraph_id, sentence_id
from app.util.nfc import nfc
from app.util.textsplit import split_sentences

_CAPTION = re.compile(r"^(fig(?:ure)?\.?\s*\d+)", re.IGNORECASE)
_TERMINAL = tuple(".!?:;\u0964")
_LIST = re.compile(r"^\s*(?:[•◦▪●■\-–*]|\(?(?:\d{1,2}|[a-zA-Z])[.)])\s+")
MAX_SENTENCES = 99


def _body_size(blocks: list[dict]) -> float:
    sizes = [b["size"] for b in blocks for _ in range(max(1, len(b["text"]) // 20)) if b["kind"] == "text" and b["size"]]
    return statistics.median(sizes) if sizes else 11.0


def _heading_level(block: dict, body: float, levels: list[float]) -> int | None:
    if block.get("heading"):
        return block["heading"]
    text = block["text"]
    if block["kind"] == "text" and block["size"] >= body * 1.15 and len(text) <= 150 and not text.endswith(_TERMINAL):
        return min(levels.index(block["size"]) + 1, 4)
    return None


def _merge(blocks: list[dict], body: float, levels: list[float]) -> list[dict]:
    """Join consecutive body blocks that are one paragraph (small vertical gap, or a page break mid-sentence)."""
    merged: list[dict] = []
    for b in blocks:
        b = dict(b, headingLevel=_heading_level(b, body, levels))
        prev = merged[-1] if merged else None
        b["lastPage"] = b["page"]
        mergeable = (
            prev and b["kind"] == "text" and prev["kind"] == "text" and not b["headingLevel"] and not prev["headingLevel"]
            and not b.get("ocr") and abs(prev["size"] - b["size"]) < 0.6 and "y0" in b and "y0" in prev
            and not _LIST.match(b["text"])
        )
        if mergeable:
            same_page = prev["lastPage"] == b["page"]
            close = same_page and 0 <= b["y0"] - prev["y1"] < 0.5 * b["size"]
            continued = not same_page and not prev["text"].endswith(_TERMINAL) and b["text"][:1].islower()
            mergeable = close or continued
        if mergeable:
            prev["text"] = f"{prev['text']} {b['text']}"
            prev["y1"] = b["y1"]
            prev["lastPage"] = b["page"]  # the paragraph keeps the page it starts on
        else:
            merged.append(b)
    return merged


def build_ids(extracted: dict, fallback_title: str, title: str | None = None) -> dict:
    """Mint ids once. The result is saved as stage-ids.json and reused on re-runs."""
    blocks = extracted["blocks"]
    body = _body_size(blocks)
    candidate_sizes = sorted({b["size"] for b in blocks if b["kind"] == "text" and b["size"] >= body * 1.15}, reverse=True)
    merged = _merge(blocks, body, candidate_sizes)
    paragraphs: list[dict] = []
    figures = {f["ref"]: f for f in extracted["figures"]}
    skip_next_caption = False
    for pos, b in enumerate(merged):
        if skip_next_caption:
            skip_next_caption = False
            continue
        entry = _paragraph_for(b, merged[pos + 1] if pos + 1 < len(merged) else None, figures)
        if entry is None:
            continue
        entry["ocr"] = bool(b.get("ocr"))
        skip_next_caption = bool(entry.pop("consumedCaption", False))
        for chunk in _split_oversized(entry):
            paragraphs.append(chunk)
    for n, p in enumerate(paragraphs, start=1):
        pid = paragraph_id(n) if n < 1000 else f"p{n}"
        p["id"] = pid
        for k, s in enumerate(p["sentences"], start=1):
            s["id"] = sentence_id(pid, k)
    heading = next((p for p in paragraphs if p["kind"] == "heading"), None)
    first = heading["sentences"][0] if heading else None
    name = nfc((title or "").strip())
    if name and (first is None or first["source"].strip().casefold() != name.casefold()):
        first = None  # the teacher's title differs from the heading, so it gets its own translation
    return {"title": first["source"] if first else name or fallback_title,
            "titleSentenceId": first["id"] if first else None, "paragraphs": paragraphs,
            "equations": extracted["equations"], "figures": extracted["figures"]}


def _paragraph_for(b: dict, nxt: dict | None, figures: dict) -> dict | None:
    if b["kind"] == "equation":
        return {"kind": "equation", "page": b["page"], "ref": b["ref"], "sentences": [{"source": nfc(b["text"])}]}
    if b["kind"] == "figure" and b.get("explained"):
        # Written for this picture by the page stage, so no caption from the book is looked for.
        return {"kind": "figure", "page": b["page"], "ref": b["ref"],
                "sentences": [{"source": s} for s in split_sentences(b["text"])] or [{"source": "A picture from the page."}]}
    if b["kind"] == "figure":
        fig = figures[b["ref"]]
        caption = nxt["text"] if nxt and nxt["kind"] == "text" and _CAPTION.match(nxt["text"]) else ""
        fig["caption"] = caption
        number = b["ref"].split("-")[1]
        return {"kind": "figure", "page": b["page"], "ref": b["ref"], "consumedCaption": bool(caption),
                "sentences": [{"source": nfc(caption or f"Figure {number}.")}]}
    if not b["text"].strip():
        return None
    if b["headingLevel"]:
        return {"kind": "heading", "headingLevel": b["headingLevel"], "page": b["page"], "sentences": [{"source": b["text"]}]}
    kind = "list_item" if b.get("list") or _LIST.match(b["text"]) else "text"
    text = _LIST.sub("", b["text"], count=1) if kind == "list_item" else b["text"]
    return {"kind": kind, "page": b["page"], "sentences": [{"source": s} for s in split_sentences(text)]}


def _split_oversized(entry: dict) -> list[dict]:
    sentences = entry["sentences"]
    if len(sentences) <= MAX_SENTENCES:
        return [entry]
    return [dict(entry, sentences=sentences[i:i + MAX_SENTENCES]) for i in range(0, len(sentences), MAX_SENTENCES)]
