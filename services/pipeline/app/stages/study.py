"""P5/P6: study material, mind map and Q&A with citation, depth and option-rule validation in code."""
import math
import re
from collections.abc import Callable

from app.llm import prompts
from app.llm.adapter import InvalidOutput, LlmProvider
from app.llm.schemas import ComparisonOut, LeakOut, MindmapOut, QaOut, QuizOut, SummaryCardsOut
from app.stages.flags import FlagBook
from app.stages.translate import with_markers
from app.util.ids import unique_slug
from app.util.nfc import nfc
from app.util.numbers import strip_markers

MAX_FLASHCARDS, MAX_QUIZ, MAX_QA, MAX_TABLES = 12, 8, 20, 3
# A chapter made page by page gets cards and questions from every part of it, more of them the longer it is.
MAX_PAGED_FLASHCARDS, MAX_PAGED_QUIZ, PAGES_PER_GROUP = 30, 24, 4
Validated = tuple[dict | None, list[str]]


def chapter_paragraphs(content: dict) -> list[dict]:
    """[{id, text}] standard-level text with markers removed (what the model is shown)."""
    out = []
    for p in content["paragraphs"]:
        text = " ".join(strip_markers(s["standard"]) for s in p["sentences"] if s["standard"].strip())
        if text:
            out.append({"id": p["id"], "text": text})
    return out


def cite(ids: list[str], valid: set[str]) -> list[str]:
    seen: list[str] = []
    for i in ids or []:
        if i in valid and i not in seen:
            seen.append(i)
    return seen


def _clean(text: str | None) -> str:
    return nfc(" ".join((text or "").split()))


def run_piece(call: Callable[[str], list], validate: Callable[[object], Validated], label: str, flags: FlagBook) -> list[dict]:
    """Validate each item; regenerate the piece once if any are invalid; drop what is still invalid (and flag it)."""
    def split(items):
        ok, bad = [], []
        for item in items:
            norm, errs = validate(item)
            orig = getattr(item, "id", "?")
            if norm is not None:
                ok.append((orig, norm))
            else:
                bad.append((orig, errs))
        return ok, bad
    good, bad = split(call(""))
    if bad:
        note = "RETRY. These items were invalid, return the full corrected list: " + "; ".join(
            f"{i}: {', '.join(e)}" for i, e in bad)
        more_good, bad = split(call(note))
        have = {orig for orig, _ in good}
        good += [(o, n) for o, n in more_good if o not in have]
        have = {orig for orig, _ in good}
        bad = [(i, e) for i, e in bad if i not in have]
    result = [norm for _, norm in good]
    for item_id, errs in bad:
        flags.add("missing_citation", f"Dropped {label} \"{item_id}\": {', '.join(errs)}.")
    return result


def _safe_call(fn: Callable[[], list]) -> list:
    try:
        return fn()
    except InvalidOutput:
        return []


# ---- validators -------------------------------------------------------------------------
def make_flashcard_validator(valid: set[str], term_ids: set[str], taken: set[str]):
    def validate(c) -> Validated:
        errs, cites = [], cite(c.paragraphIds, valid)
        if not cites:
            errs.append("cites no paragraph of this chapter")
        if not _clean(c.front) or not _clean(c.back):
            errs.append("front or back is empty")
        if errs:
            return None, errs
        card = {"id": unique_slug(c.id or c.front, taken), "front": _clean(c.front), "back": _clean(c.back),
                "paragraphIds": cites}
        if c.termId in term_ids:
            card["termId"] = c.termId
        return card, []
    return validate


def make_table_validator(valid: set[str], taken: set[str]):
    def validate(t) -> Validated:
        errs, cites = [], cite(t.paragraphIds, valid)
        if not cites:
            errs.append("cites no paragraph of this chapter")
        if not 2 <= len(t.columns) <= 4:
            errs.append("needs 2 to 4 columns")
        if not 1 <= len(t.rows) <= 8 or any(len(r) != len(t.columns) for r in t.rows):
            errs.append("needs 1 to 8 rows with one cell per column")
        if errs:
            return None, errs
        return {"id": unique_slug(t.id or t.title, taken), "title": _clean(t.title), "columns": [_clean(c) for c in t.columns],
                "rows": [[_clean(c) for c in r] for r in t.rows], "paragraphIds": cites}, []
    return validate


def make_quiz_validator(valid: set[str], taken: set[str]):
    def validate(q) -> Validated:
        errs, cites = [], cite(q.paragraphIds, valid)
        if not cites:
            errs.append("cites no paragraph of this chapter")
        ids = [o.id for o in q.options]
        if not 2 <= len(ids) <= 5 or len(set(ids)) != len(ids) or any(not re.fullmatch(r"[a-e]", i) for i in ids):
            errs.append("needs 2 to 5 options with unique ids a to e")
        elif q.correctOptionId not in ids:
            errs.append("correctOptionId is not among the options")
        if not _clean(q.stem) or not _clean(q.hint) or not _clean(q.explanation):
            errs.append("stem, hint or explanation is empty")
        if errs:
            return None, errs
        correct = next(o.text for o in q.options if o.id == q.correctOptionId).strip().lower()
        for o in q.options:
            if o.id != q.correctOptionId and not _clean(o.ifChosen):
                errs.append(f"wrong option {o.id} has no ifChosen feedback")
            elif o.id != q.correctOptionId and len(correct) >= 4 and correct in (o.ifChosen or "").lower():
                errs.append(f"feedback for option {o.id} states the right answer")
        if len(correct) >= 4 and correct in q.hint.lower():
            errs.append("the hint states the right answer")
        if errs:
            return None, errs
        options = [({"id": o.id, "text": _clean(o.text)} | ({"ifChosen": _clean(o.ifChosen)} if o.id != q.correctOptionId else {}))
                   for o in sorted(q.options, key=lambda o: o.id)]
        item = {"id": unique_slug(q.id or q.stem, taken), "type": "mcq", "stem": _clean(q.stem), "options": options,
                "correctOptionId": q.correctOptionId, "hint": _clean(q.hint), "explanation": _clean(q.explanation),
                "paragraphIds": cites}
        if q.difficulty in ("easy", "medium", "hard"):
            item["difficulty"] = q.difficulty
        return item, []
    return validate


def make_qa_validator(valid: set[str], taken: set[str], terms: list[dict]):
    def validate(i) -> Validated:
        errs, cites = [], cite(i.paragraphIds, valid)
        questions = [_clean(q) for q in i.questions if _clean(q)]
        if not cites:
            errs.append("cites no paragraph of this chapter")
        if len(questions) < 2:
            errs.append("needs at least 2 question phrasings")
        if not _clean(i.answer):
            errs.append("answer is empty")
        if errs:
            return None, errs
        return {"id": unique_slug(i.id or questions[0], taken), "questions": questions,
                "answer": with_markers(_clean(i.answer), terms), "paragraphIds": cites}, []
    return validate


# ---- mind map -----------------------------------------------------------------------------
def normalise_mindmap(out: MindmapOut, valid: set[str], term_ids: set[str]) -> tuple[list[dict] | None, list[str]]:
    dropped: list[str] = []
    taken: set[str] = set()

    def node(n, depth, parent):
        cites = cite(n.paragraphIds, valid)
        label = _clean(n.label)
        if not cites or not label:
            dropped.append(f"{n.id}: no label or no valid citation")
            return None
        d = {"id": unique_slug(n.id or label, taken), "parentId": parent, "depth": depth,
             "label": label if len(label) <= 60 else label[:59].rstrip() + "…", "paragraphIds": cites}
        if depth == 2:
            if not _clean(n.definition) or not _clean(n.example):
                dropped.append(f"{n.id}: card needs a definition and an example")
                return None
            d.update(definition=_clean(n.definition), example=_clean(n.example))
        if n.termId in term_ids:
            d["termId"] = n.termId
        if n.examImportant is not None:
            d["examImportant"] = n.examImportant
        return d

    roots = [n for n in out.nodes if n.depth == 0 and n.parentId is None]
    root = node(roots[0], 0, None) if roots else None
    if not root:
        return None, dropped
    nodes, chunk_ids = [root], {}
    for n in out.nodes:
        if n.depth == 1 and n.parentId == roots[0].id and len(chunk_ids) < 5:
            d = node(n, 1, root["id"])
            if d:
                chunk_ids[n.id] = d["id"]
                nodes.append(d)
    if len(chunk_ids) < 4:
        return None, dropped
    for n in out.nodes:
        if n.depth == 2 and n.parentId in chunk_ids:
            d = node(n, 2, chunk_ids[n.parentId])
            if d:
                nodes.append(d)
    return nodes, dropped


def fallback_mindmap(content: dict, title: str) -> list[dict]:
    """Chunks-only map built from the chapter's own paragraphs (no model), used when generation fails twice."""
    paras = [p for p in content["paragraphs"] if p["kind"] in ("text", "list_item")] or content["paragraphs"]
    count = 4 if len(paras) < 5 else 5
    groups = [paras[i * len(paras) // count:(i + 1) * len(paras) // count] or [paras[-1]] for i in range(count)]
    label = lambda text: (text if len(text) <= 40 else text[:39].rstrip() + "…")  # noqa: E731
    nodes = [{"id": "root", "parentId": None, "depth": 0, "label": label(_clean(title)) or "Chapter",
              "paragraphIds": [paras[0]["id"]]}]
    for i, group in enumerate(groups, start=1):
        first = strip_markers(group[0]["sentences"][0]["standard"]) if group[0]["sentences"] else group[0]["id"]
        nodes.append({"id": f"chunk-{i}", "parentId": "root", "depth": 1, "label": label(_clean(first)) or f"Part {i}",
                      "paragraphIds": [p["id"] for p in group]})
    return nodes


def ensure_min_qa(items: list[dict], content: dict, glossary: dict, flags: FlagBook, taken: set[str]) -> list[dict]:
    """qa.schema.json needs at least 2 items. Fill from glossary definitions, then from paragraphs (grounded, no model)."""
    if len(items) >= 2:
        return items
    flags.add("missing_citation", "Fewer than 2 valid Q&A items were generated; the rest were filled from the glossary and text. Please review.")
    for t in glossary["terms"]:
        if len(items) >= 2:
            break
        if t["definition"]:
            items.append({"id": unique_slug(f"what-is-{t['id']}", taken), "questions": [f"{t['localized']}?", f"What is {t['en']}?"],
                          "answer": with_markers(t["definition"], glossary["terms"]), "paragraphIds": list(t["paragraphIds"])})
    for p in chapter_paragraphs(content):
        if len(items) >= 2:
            break
        items.append({"id": unique_slug(f"about-{p['id']}", taken), "questions": [f"{p['id']}?", f"What does {p['id']} say?"],
                      "answer": p["text"], "paragraphIds": [p["id"]]})
    return items


# ---- page by page --------------------------------------------------------------------------
def page_groups(content: dict) -> list[tuple[int, list[dict]]]:
    """(pages in the group, its paragraphs) for every run of up to four pages that have something to study."""
    paragraphs = chapter_paragraphs(content)
    page_of = {p["id"]: p.get("page") for p in content["paragraphs"]}
    pages = sorted({page_of[p["id"]] for p in paragraphs if page_of[p["id"]]})
    if not pages:
        return []
    size = math.ceil(len(pages) / math.ceil(len(pages) / PAGES_PER_GROUP))
    out = []
    for start in range(0, len(pages), size):
        chunk = set(pages[start:start + size])
        out.append((len(chunk), [p for p in paragraphs if page_of[p["id"]] in chunk]))
    return out


def cards_and_quiz(provider: LlmProvider, language: str, title: str, paragraphs: list[dict], terms: list[dict], valid: set[str],
                   cards: int, questions: int, card_ids: set[str], quiz_ids: set[str], flags: FlagBook) -> tuple[list, list]:
    """Flashcards and quiz questions from these paragraphs only. The id sets are added to, so groups never collide."""
    if not paragraphs:
        return [], []
    term_ids = {t["id"] for t in terms}
    here = {p["id"] for p in paragraphs}
    data = {"title": title, "cards": cards, "questions": questions,
            "terms": [{k: t[k] for k in ("id", "en", "localized", "definition", "paragraphIds")}
                      for t in terms if here & set(t["paragraphIds"])]}
    chapter = prompts.chapter_block(paragraphs)

    def ask(name: str, schema, note: str):
        system, prompt = prompts.render(name, language, data, chapter=chapter, retry_note=note,
                                        card_count=str(cards), quiz_count=str(questions))
        return provider.generate_json(task=name, tier="bulk", system=system, prompt=prompt, schema=schema)

    made_cards = run_piece(lambda n: _safe_call(lambda: ask("summary_flashcards", SummaryCardsOut, n).flashcards),
                           make_flashcard_validator(valid, term_ids, card_ids), "flashcard", flags)[:cards] if cards else []
    made_quiz = run_piece(lambda n: _safe_call(lambda: ask("quiz", QuizOut, n).questions),
                          make_quiz_validator(valid, quiz_ids), "quiz question", flags)[:questions] if questions else []
    return made_cards, made_quiz


def _paged(provider: LlmProvider, language: str, content: dict, terms: list[dict], flags: FlagBook) -> tuple[list, list]:
    groups = page_groups(content)
    pages = sum(n for n, _ in groups)
    total_cards = min(MAX_PAGED_FLASHCARDS, max(8, round(pages * 1.4)))
    total_quiz = min(MAX_PAGED_QUIZ, max(6, pages))
    cards: list[dict] = []
    quiz: list[dict] = []
    card_ids: set[str] = set()
    quiz_ids: set[str] = set()
    valid = {p["id"] for p in content["paragraphs"]}
    for n, paragraphs in groups:
        more_cards, more_quiz = cards_and_quiz(provider, language, content["title"]["target"], paragraphs, terms, valid,
                                               math.ceil(total_cards * n / pages), math.ceil(total_quiz * n / pages),
                                               card_ids, quiz_ids, flags)
        cards += [c for c in more_cards if c["front"].casefold() not in {x["front"].casefold() for x in cards}]
        quiz += [q for q in more_quiz if q["stem"].casefold() not in {x["stem"].casefold() for x in quiz}]
    return cards[:MAX_PAGED_FLASHCARDS], quiz[:MAX_PAGED_QUIZ]


# ---- orchestration -------------------------------------------------------------------------
def generate_study(provider: LlmProvider, language: str, content: dict, glossary: dict, flags: FlagBook,
                   tick: Callable[[float], None] = lambda f: None) -> dict:
    paragraphs = chapter_paragraphs(content)
    valid = {p["id"] for p in content["paragraphs"]}
    terms = glossary["terms"]
    term_ids = {t["id"] for t in terms}
    chapter = prompts.chapter_block(paragraphs)
    data = {"title": content["title"]["target"],
            "terms": [{k: t[k] for k in ("id", "en", "localized", "definition", "paragraphIds")} for t in terms]}

    paged = bool(content.get("pages"))

    def ask(name: str, schema, note: str, tier="bulk"):
        counts = {"card_count": "0"} if paged and name == "summary_flashcards" else {}
        system, prompt = prompts.render(name, language, data | ({"cards": 0} if counts else {}), chapter=chapter,
                                        retry_note=note, **counts)
        return provider.generate_json(task=name, tier=tier, system=system, prompt=prompt, schema=schema)

    taken: set[str] = set()
    tables = run_piece(lambda n: _safe_call(lambda: ask("comparison", ComparisonOut, n).tables),
                       make_table_validator(valid, taken), "comparison table", flags)[:MAX_TABLES]
    tick(0.15)
    summary_out = _safe_call_one(lambda: ask("summary_flashcards", SummaryCardsOut, ""))
    summary = _summary(summary_out, valid, terms, content, flags)
    if paged:
        cards, quiz = _paged(provider, language, content, terms, flags)
    else:
        taken = set()
        cards = run_piece(lambda n: _safe_call(lambda: (ask("summary_flashcards", SummaryCardsOut, n) if n else summary_out).flashcards)
                          if summary_out else [], make_flashcard_validator(valid, term_ids, taken), "flashcard", flags)[:MAX_FLASHCARDS]
        tick(0.35)
        taken = set()
        quiz = run_piece(lambda n: _safe_call(lambda: ask("quiz", QuizOut, n).questions),
                         make_quiz_validator(valid, taken), "quiz question", flags)[:MAX_QUIZ]
    tick(0.55)
    nodes = _mindmap(ask, valid, term_ids, content, flags)
    tick(0.75)
    taken = set()
    qa = run_piece(lambda n: _safe_call(lambda: ask("qa", QaOut, n).items),
                   make_qa_validator(valid, taken, terms), "Q&A item", flags)[:MAX_QA]
    qa = ensure_min_qa(qa, content, glossary, flags, taken)
    check_figure_leaks(provider, language, content, quiz, flags)
    flag_internal_codes(summary, cards, quiz, qa, flags)
    tick(1.0)
    chapter_id = content["chapterId"]
    study = {"schemaVersion": "1.0", "chapterId": chapter_id, "summary": summary, "workedExamples": [],
             "flashcards": cards, "quiz": quiz}
    if tables:
        study["comparisonTables"] = tables
    return {"study": study, "mindmap": {"schemaVersion": "1.0", "chapterId": chapter_id, "nodes": nodes},
            "qa": {"schemaVersion": "1.0", "chapterId": chapter_id, "items": qa}}


def _safe_call_one(fn):
    try:
        return fn()
    except InvalidOutput:
        return None


def _summary(out, valid: set[str], terms: list[dict], content: dict, flags: FlagBook) -> dict:
    if out is not None:
        cites, text = cite(out.summary.paragraphIds, valid), _clean(out.summary.text)
        if cites and text:
            return {"text": with_markers(text, terms), "paragraphIds": cites}
    flags.add("missing_citation", "The generated summary was invalid; the first sentences of the chapter were used instead. Please review.")
    body = [p for p in content["paragraphs"] if p["kind"] == "text"][:2] or content["paragraphs"][:1]
    text = " ".join(strip_markers(s["simple"]) for p in body for s in p["sentences"])
    return {"text": with_markers(_clean(text), terms), "paragraphIds": [p["id"] for p in body]}


def _mindmap(ask, valid, term_ids, content, flags: FlagBook) -> list[dict]:
    note = ""
    for _ in range(2):
        try:
            nodes, dropped = normalise_mindmap(ask("mindmap", MindmapOut, note), valid, term_ids)
        except InvalidOutput:
            nodes, dropped = None, ["the model output was not usable"]
        if nodes:
            for d in dropped:
                flags.add("missing_citation", f"Dropped mind-map node {d}.")
            return nodes
        note = "RETRY. The map was invalid (" + "; ".join(dropped[:5]) + "). Return exactly one root, 4 to 5 chunks, cited cards."
    flags.add("missing_citation", "The generated mind map was invalid twice; a simple map was built from the chapter text. Please review.")
    return fallback_mindmap(content, content["title"]["target"])


_CODE = re.compile(r"(?<![A-Za-z0-9])p\d{3}(?![A-Za-z0-9])")


def flag_internal_codes(summary: dict, cards: list[dict], quiz: list[dict], qa: list[dict], flags: FlagBook) -> None:
    """The prompts forbid paragraph ids in text; one that slips through is shown to the teacher."""
    texts = [("The summary", [summary["text"]])]
    texts += [(f"Flashcard \"{c['front'][:60]}\"", [c["front"], c["back"]]) for c in cards]
    texts += [(f"Quiz question \"{q['stem'][:60]}\"", [q["stem"], q["hint"], q["explanation"]]
               + [t for o in q["options"] for t in (o["text"], o.get("ifChosen", ""))]) for q in quiz]
    texts += [(f"Prepared answer \"{i['questions'][0][:60]}\"", [i["answer"]]) for i in qa]
    for label, parts in texts:
        codes = sorted({m for part in parts for m in _CODE.findall(part)})
        if codes:
            flags.add("low_confidence", f"{label} mentions an internal code ({', '.join(codes)}). "
                                        "Students cannot see these codes, so reword it.")


def check_figure_leaks(provider: LlmProvider, language: str, content: dict, quiz: list[dict], flags: FlagBook) -> None:
    """P6 plus a code check: a figure description must not contain a quiz question's correct answer."""
    figures = content.get("figures", [])
    if not figures or not quiz:
        return
    para_of = {p.get("figureId"): p["id"] for p in content["paragraphs"] if p["kind"] == "figure"}
    leaks: set[tuple[str, str]] = set()
    for q in quiz:
        correct = next(o["text"] for o in q["options"] if o["id"] == q["correctOptionId"]).strip().lower()
        for f in figures:
            if len(correct) >= 4 and correct in f["longDescription"].lower():
                leaks.add((q["id"], f["id"]))
    data = {"quiz": [{"quizId": q["id"], "stem": q["stem"], "correct": next(o["text"] for o in q["options"] if o["id"] == q["correctOptionId"])} for q in quiz],
            "figures": [{"figureId": f["id"], "longDescription": f["longDescription"]} for f in figures]}
    system, prompt = prompts.render("leak_check", language, data)
    try:
        out = provider.generate_json(task="leak_check", tier="bulk", system=system, prompt=prompt, schema=LeakOut)
        leaks |= {(i.quizId, i.figureId) for i in out.leaks if i.quizId in {q["id"] for q in quiz}}
    except InvalidOutput:
        pass
    for quiz_id, figure_id in sorted(leaks):
        flags.add("missing_citation", f"The description of figure \"{figure_id}\" may reveal the answer to quiz question \"{quiz_id}\". Please review it.",
                  paragraph_id=para_of.get(figure_id))

