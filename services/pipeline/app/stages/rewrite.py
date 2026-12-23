"""Make one page of a draft again as Explain, Short or Skip, leaving every other page as the teacher left it.

The page's paragraphs, flashcards and quiz questions are replaced. Other items that pointed at the old paragraphs are
moved to the new ones and flagged, so the teacher checks them. Ids of removed paragraphs are never used again.
"""
import copy
import re
from pathlib import Path

from app.llm.adapter import LlmProvider
from app.stages.assemble import assemble_content
from app.stages.flags import FlagBook
from app.stages.pages import add_page_flags, explain_page
from app.stages.segment import build_ids
from app.stages.study import MAX_PAGED_FLASHCARDS, MAX_PAGED_QUIZ, cards_and_quiz, chapter_paragraphs
from app.stages.translate import translate_sentences
from app.stages.verify import run_verify
from app.util.ids import paragraph_id, sentence_id
from app.util.nfc import nfc_deep

NEW_STUDY = {"explain": (3, 2), "short": (1, 1), "skip": (0, 0)}  # flashcards, quiz questions for the page


class NothingLeft(ValueError):
    """Skipping this page would leave the chapter without any text."""


def _new_paragraphs(provider: LlmProvider, language: str, content: dict, glossary: dict, extracted: dict, page: dict,
                    made: dict, last: int, flags: FlagBook) -> dict:
    """The rewritten page as a small content object of its own, translated and checked like a whole chapter."""
    number = page["n"]
    ids = build_ids(nfc_deep({"blocks": made["blocks"], "equations": extracted["equations"], "figures": extracted["figures"]}), "Page")
    for n, p in enumerate(ids["paragraphs"], start=last + 1):
        p["id"] = paragraph_id(n) if n < 1000 else f"p{n}"
        for k, s in enumerate(p["sentences"], start=1):
            s["id"] = sentence_id(p["id"], k)
    ids.update(pages=[page], titleSentenceId=None)
    terms = glossary["terms"]
    sentences = [{"id": s["id"], "source": s["source"]} for p in ids["paragraphs"] if p["kind"] != "equation" for s in p["sentences"]]
    sentences.append({"id": f"page-{number}", "source": made["title"]})
    translations = translate_sentences(provider, language, sentences, [{"en": t["en"], "localized": t["localized"]} for t in terms])
    part = assemble_content(content["chapterId"], language, ids, translations, terms, flags, provider.confidence_cap, {})
    part = nfc_deep(part)
    run_verify(provider, language, part, glossary, ids, flags)
    return part


def _cited(draft: dict):
    """Every item outside the flashcards and quiz that points at paragraphs, with what the teacher calls it."""
    yield "the summary", draft["study"]["summary"]
    for term in draft["glossary"]["terms"]:
        yield "word", term
    for kind, items in (("worked example", draft["study"].get("workedExamples") or []),
                        ("table", draft["study"].get("comparisonTables") or []),
                        ("mind map item", draft["mindmap"]["nodes"]), ("prepared answer", draft["qa"]["items"])):
        for item in items:
            yield kind, item


def _renumber(new: list[dict], old: list[dict]) -> list[dict]:
    """New flag ids that cannot collide with the ones kept."""
    top = max((int(m.group(1)) for f in old if (m := re.match(r"flag-(\d+)-", f["id"]))), default=0)
    for n, flag in enumerate(new, start=top + 1):
        flag["id"] = f"flag-{n:03d}-{flag['id'].split('-', 2)[2]}"
    return old + new


def rewrite_page(provider: LlmProvider, draft: dict, stored: dict, number: int, mode: str, media_dir: Path) -> tuple[dict, int]:
    """Returns (the changed draft, the highest paragraph number used so far)."""
    draft = copy.deepcopy(draft)
    content, glossary, study = draft["content"], draft["glossary"], draft["study"]
    language = content["targetLanguage"]
    page = next(p for p in content["pages"] if p["n"] == number)
    extracted = copy.deepcopy(stored["extracted"])
    png = (media_dir / Path(page["image"]).name).read_bytes()
    made = explain_page(provider, language, extracted, number, page["label"], png, mode=mode)

    removed = {p["id"] for p in content["paragraphs"] if p.get("page") == number}
    before = [p for p in content["paragraphs"] if p.get("page", 0) < number]
    after = [p for p in content["paragraphs"] if p.get("page", 0) > number]
    last = max([stored.get("lastParagraph", 0)] + [int(p["id"][1:]) for p in content["paragraphs"]])
    flags = FlagBook()
    part = {"paragraphs": []}
    if made["blocks"]:
        part = _new_paragraphs(provider, language, content, glossary, extracted, page, made, last, flags)
    new = part["paragraphs"]
    if not before and not new and not after:
        raise NothingLeft("A chapter needs at least one page with something to study.")
    anchor = (new[0] if new else before[-1] if before else after[0])["id"]

    content["paragraphs"] = before + new + after
    for kind, ref in (("figures", "figureId"), ("equations", "equationId")):
        used = {p[ref] for p in content["paragraphs"] if p.get(ref)}
        items = [x for x in content.get(kind, []) if x["id"] in used and x["id"] not in {p.get(ref) for p in new}]
        items += part.get(kind, [])
        if items:
            content[kind] = items
        else:
            content.pop(kind, None)
    title = part["pages"][0]["title"] if new else page["title"]
    page.update(mode=made["mode"], title=title)
    if made["reason"]:
        page["reason"] = made["reason"]
    else:
        page.pop("reason", None)

    # flashcards and quiz: the page's own go, new ones come in, and the list stays in page order
    page_of = {p["id"]: p.get("page", 0) for p in content["paragraphs"]}
    dropped: dict[str, set[str]] = {"flashcards": set(), "quiz": set()}
    for key in dropped:
        kept = []
        for item in study[key]:
            left = [i for i in item["paragraphIds"] if i not in removed]
            if left:
                kept.append(item | {"paragraphIds": left})
            else:
                dropped[key].add(item["id"])
        study[key] = kept
    cards_wanted, quiz_wanted = NEW_STUDY[made["mode"]]
    cards, quiz = cards_and_quiz(provider, language, content["title"]["target"], chapter_paragraphs({"paragraphs": new}),
                                 glossary["terms"], {p["id"] for p in new},
                                 min(cards_wanted, MAX_PAGED_FLASHCARDS - len(study["flashcards"])),
                                 min(quiz_wanted, MAX_PAGED_QUIZ - len(study["quiz"])),
                                 {c["id"] for c in study["flashcards"]}, {q["id"] for q in study["quiz"]}, flags)
    for key, made_items in (("flashcards", cards), ("quiz", quiz)):
        study[key] = sorted(study[key] + made_items, key=lambda x: page_of.get(x["paragraphIds"][0], 0))

    touched: dict[str, int] = {}
    for kind, item in _cited(draft):
        if removed & set(item["paragraphIds"]):
            item["paragraphIds"] = [i for i in item["paragraphIds"] if i not in removed] or [anchor]
            touched[kind] = touched.get(kind, 0) + 1
    if touched:
        names = ", ".join(k if k == "the summary" else f"{n} {k}{'s' if n > 1 else ''}" for k, n in touched.items())
        flags.add("page_check", f"Page {page['label']} was made again. These pointed at its old text, so check them: {names}.",
                  paragraph_id=anchor)
    add_page_flags(flags, {"pages": content["pages"], "paragraphs": new}, [{"n": number, "message": m} for m in made["notes"]])

    draft["flags"] = _renumber(flags.flags, [f for f in draft["flags"] if f.get("paragraphId") not in removed])
    for key, gone in dropped.items():
        if draft.get("english", {}).get(key):
            draft["english"][key] = [x for x in draft["english"][key] if x["id"] not in gone]
    return draft, max([last] + [int(p["id"][1:]) for p in new])
