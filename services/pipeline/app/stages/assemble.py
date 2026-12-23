"""Build content.json (and its flags) from minted ids, translations and extracted equations/figures."""
from app.stages.flags import FlagBook
from app.stages.translate import with_markers
from app.util.nfc import nfc
from app.util.numbers import strip_markers

MAX_CONFIDENCE = 0.9
FAILED_CONFIDENCE = 0.1


def _alt(text: str) -> str:
    return text if len(text) <= 125 else text[:124].rstrip() + "…"


def assemble_content(chapter_id: str, language: str, ids: dict, translations: dict, terms: list[dict],
                     flags: FlagBook, confidence_cap: float | None, source_meta: dict) -> dict:
    cap = min(MAX_CONFIDENCE, confidence_cap if confidence_cap is not None else 1.0)
    equations = {e["ref"]: e for e in ids["equations"]}
    figures = {f["ref"]: f for f in ids["figures"]}
    out_eq, out_fig, paragraphs = [], [], []
    ocr_pages: set[int] = set()
    for p in ids["paragraphs"]:
        para = {"id": p["id"], "kind": p["kind"]}
        if ids.get("pages"):
            para["page"] = p["page"]
        if p["kind"] == "heading":
            para["headingLevel"] = p["headingLevel"]
        if p["kind"] == "equation":
            _add_equation(p, equations[p["ref"]], para, out_eq, flags)
        if p["kind"] == "figure":
            _add_figure(p, figures[p["ref"]], para, out_fig, flags)
        para["sentences"] = [_sentence(s, p["kind"], translations, terms, cap, flags) for s in p["sentences"]]
        paragraphs.append(para)
        if p.get("ocr") and p["page"] not in ocr_pages:
            ocr_pages.add(p["page"])
            flags.add("ocr_uncertain", f"Page {p['page']} was read by OCR. Compare the English text with the page.", paragraph_id=p["id"])
        if confidence_cap is not None:
            flags.add("low_confidence", "Made by a local model, which is weaker than the default. Please review this paragraph carefully.",
                      paragraph_id=p["id"])
    if source_meta.get("suspectedLegacyFont") and paragraphs:
        flags.add("ocr_uncertain", "The PDF may use an old font that garbles non-English text. Check the extracted text.",
                  paragraph_id=paragraphs[0]["id"])
    title_target = translations.get("title") or ("", "")
    first = ids["titleSentenceId"]
    target = next((strip_markers(s["standard"]) for p in paragraphs for s in p["sentences"] if s["id"] == first), None) \
        if first else (title_target[0] or ids["title"])
    content = {"schemaVersion": "1.0", "chapterId": chapter_id, "title": {"source": nfc(ids["title"]), "target": nfc(target or ids["title"])},
               "sourceLanguage": "en", "targetLanguage": language, "paragraphs": paragraphs}
    if out_eq:
        content["equations"] = out_eq
    if out_fig:
        content["figures"] = out_fig
    if ids.get("pages"):
        content["pages"] = [_page(page, translations) for page in ids["pages"]]
    return content


def _page(page: dict, translations: dict) -> dict:
    pair = translations.get(f"page-{page['n']}")
    title = strip_markers(pair[0]) if pair else page["title"]
    out = {"n": page["n"], "label": page["label"], "title": nfc(title)[:120], "mode": page["mode"], "image": page["image"]}
    if page.get("reason"):
        out["reason"] = page["reason"]
    return out


def _sentence(s: dict, kind: str, translations: dict, terms: list[dict], cap: float, flags: FlagBook) -> dict:
    base = {"id": s["id"], "source": s["source"]}
    if kind == "equation":
        return base | {"standard": s["source"], "simple": s["source"], "status": "draft", "confidence": 1.0}
    pair = translations.get(s["id"])
    if pair is None:
        flags.add("low_confidence", "Automatic translation failed for this sentence, so the English text was kept. Please translate it.",
                  sentence_id=s["id"])
        return base | {"standard": s["source"], "simple": s["source"], "status": "flagged", "confidence": FAILED_CONFIDENCE}
    return base | {"standard": with_markers(pair[0], terms), "simple": with_markers(pair[1], terms),
                   "status": "draft", "confidence": cap}


def _add_equation(p: dict, raw: dict, para: dict, out_eq: list, flags: FlagBook) -> None:
    para["equationId"] = raw["ref"]
    if raw.get("latex"):
        out_eq.append({"id": raw["ref"], "latex": raw["latex"], "mathml": raw["mathml"], "spoken": raw["spoken"] or [raw["raw"]]})
        if raw.get("issue"):
            flags.add("ocr_uncertain", f"The model was unsure about this equation: {raw['issue']}", paragraph_id=p["id"])
    else:
        out_eq.append({"id": raw["ref"], "latex": raw["raw"], "spoken": [raw["raw"]]})
        flags.add("ocr_uncertain", "The equation could not be read by the model. The raw text was kept; please check it.", paragraph_id=p["id"])


def _add_figure(p: dict, fig: dict, para: dict, out_fig: list, flags: FlagBook) -> None:
    para["figureId"] = fig["ref"]
    if fig.get("alt"):
        out_fig.append({"id": fig["ref"], "file": fig["file"], "alt": _alt(fig["alt"]), "longDescription": fig["longDescription"]})
        if fig.get("issue"):
            flags.add("ocr_uncertain", f"The model was unsure about this figure: {fig['issue']}", paragraph_id=p["id"])
    else:
        out_fig.append({"id": fig["ref"], "file": fig["file"], "alt": _alt(fig["caption"] or p["sentences"][0]["source"]),
                        "longDescription": "No description was generated. Please write one."})
        flags.add("ocr_uncertain", "The figure could not be described by the model. Please write the alt text and description.",
                  paragraph_id=p["id"])
