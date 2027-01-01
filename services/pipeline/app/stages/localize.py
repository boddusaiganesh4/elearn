"""The chapter in more languages (MULTI-LANGUAGE-PLAN.md).

A language is a flat list of translated lines, draft.translations[code] = {strings, from, flags, checked}. Each line has a
path such as "quiz/q1/options/a/text" and remembers which English line it was made from, so a later change to the English
shows up as "out of date" and only those lines are made again. The class language is the chapter itself, so it only needs
the voice lesson.

The steps for one language: agree the key words, translate, check in code, have a second model review, fix only the lines
with problems (two rounds at most), flag what is still doubtful. Lines already in the translation memory
(DATA_DIR/memory/<code>.json, {english: translation}) are taken from there and cost nothing. The studio keeps the same
view of the English in lib/languages-view.ts.
"""
import hashlib
import json
import unicodedata
from collections.abc import Callable, Iterator
from pathlib import Path

from app.llm import prompts
from app.llm.adapter import InvalidOutput, LlmProvider, QuotaExhausted, UpstreamUnavailable
from app.llm.schemas import LocalizeCheckOut, LocalizeOut
from app.stages.english import missing_keys
from app.stages.translate import with_markers
from app.util.nfc import nfc
from app.util.numbers import number_problems, strip_markers

BATCH = 20
FIX_ROUNDS = 2
LESSON_SECTIONS = ("speakers", "topics", "lesson")
# Unicode blocks: a translation must mostly be written in its own script.
SCRIPTS = {"hi": (0x0900, 0x097F), "mr": (0x0900, 0x097F), "bn": (0x0980, 0x09FF), "as": (0x0980, 0x09FF),
           "pa": (0x0A00, 0x0A7F), "gu": (0x0A80, 0x0AFF), "or": (0x0B00, 0x0B7F), "ta": (0x0B80, 0x0BFF),
           "te": (0x0C00, 0x0C7F), "kn": (0x0C80, 0x0CFF), "ml": (0x0D00, 0x0D7F)}


class NotReady(Exception):
    """A language cannot be made from this draft yet; the message says why in words a teacher can use."""


def _t(text: str | None) -> str:
    return nfc(" ".join(strip_markers(text or "").split()))


def view(draft: dict, language: str) -> dict:
    """Everything that is written in a language, in English. For the class language only the voice lesson."""
    content, english, lesson = draft["content"], draft.get("english") or {}, draft.get("lesson")
    out: dict = {}
    if language != content["targetLanguage"]:
        simple = {e["id"]: e["simple"] for e in english.get("sentences", [])}
        meanings = {g["id"]: g for g in english.get("glossary", [])}
        out = {
            "title": {"title": content["title"]["source"]},
            "sentences": [{"id": s["id"], "standard": _t(s["source"]), "simple": _t(simple.get(s["id"], s["source"]))}
                          for p in content["paragraphs"] if p["kind"] != "equation" for s in p["sentences"]],
            "pages": english.get("pages", []), "figures": english.get("figures", []), "equations": english.get("equations", []),
            "summary": english.get("summary") or {},
            "flashcards": english.get("flashcards", []), "quiz": english.get("quiz", []),
            "workedExamples": english.get("workedExamples", []), "comparisonTables": english.get("comparisonTables", []),
            "qa": english.get("qa", []),
            "glossary": [{"id": t["id"], "localized": t["en"], **{k: meanings.get(t["id"], {}).get(k, "") for k in ("definition", "example")}}
                         for t in draft["glossary"]["terms"]],
            "mindmap": english.get("mindmap", []),
        }
    if lesson:
        out["speakers"] = dict(lesson["speakers"])
        out["topics"] = [{"id": t["id"], "title": t["title"]} for t in lesson["topics"]]
        out["lesson"] = [{"id": ln["id"], "text": _t(ln["text"])} for t in lesson["topics"] for ln in (*t["lines"], *t["again"])]
    return out


def walk(node, path: str = "") -> Iterator[tuple[str, str]]:
    """Every string of a view with its path. "id" and "n" name an item of a list; they are not translated."""
    if isinstance(node, str):
        if node.strip():
            yield path, node
    elif isinstance(node, list):
        for i, item in enumerate(node):
            name = item.get("id", item.get("n", i)) if isinstance(item, dict) else i
            yield from walk(item, f"{path}/{name}")
    elif isinstance(node, dict):
        for key, value in node.items():
            if key not in ("id", "n"):
                yield from walk(value, f"{path}/{key}" if path else key)


def fill(node, strings: dict[str, str], path: str = ""):
    """The view again, with every string replaced by its translation."""
    if isinstance(node, str):
        return strings.get(path, node) if node.strip() else node
    if isinstance(node, list):
        return [fill(v, strings, f"{path}/{v.get('id', v.get('n', i)) if isinstance(v, dict) else i}") for i, v in enumerate(node)]
    if isinstance(node, dict):
        return {k: v if k in ("id", "n") else fill(v, strings, f"{path}/{k}" if path else k) for k, v in node.items()}
    return node


def made_from(english: str) -> str:
    return hashlib.sha1(english.encode("utf-8")).hexdigest()[:12]


def _source(draft: dict, language: str) -> dict[str, str]:
    return dict(walk(view(draft, language)))


def todo(draft: dict, language: str) -> list[str]:
    """Lines with no translation, or whose English changed since."""
    have = (draft.get("translations") or {}).get(language) or {}
    strings, froms = have.get("strings") or {}, have.get("from") or {}
    return [path for path, english in _source(draft, language).items() if not strings.get(path, "").strip() or froms.get(path) != made_from(english)]


def publishable(draft: dict, language: str) -> bool:
    """The teacher approved it, nothing changed since and nothing is missing."""
    have = (draft.get("translations") or {}).get(language) or {}
    return bool(have.get("checked")) and bool(_source(draft, language)) and not todo(draft, language)


# ---------------------------------------------------------------- the checks made in code

def problems(english: str, text: str, language: str) -> list[str]:
    if not text.strip():
        return ["it is empty"]
    found = number_problems(english, text)
    letters = [c for c in text if unicodedata.category(c)[0] == "L"]
    block = SCRIPTS.get(language)
    if block and len([c for c in english if c.isalpha()]) >= 4 and letters:
        own = sum(block[0] <= ord(c) <= block[1] for c in letters)
        if own / len(letters) < 0.3:
            found.append("it is not written in the right script")
    return found


# ---------------------------------------------------------------- making a language

def memory(data_dir: Path | None, language: str) -> dict[str, str]:
    if not data_dir:
        return {}
    try:
        return json.loads((data_dir / "memory" / f"{language}.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _locked(terms: dict[str, str], batch: list[tuple[str, str]]) -> str:
    text = " ".join(english for _, english in batch).lower()
    used = [{"en": en, "localized": localized} for en, localized in terms.items() if en.lower() in text]
    return prompts.locked_pairs(used)


def _ask(provider: LlmProvider, language: str, batch: list[tuple[str, str]], terms: dict[str, str], notes: dict[str, str]) -> dict[str, str]:
    items = [{"id": path, "en": english, **({"problem": notes[path]} if path in notes else {})} for path, english in batch]
    system, prompt = prompts.render("localize", language, {"items": items}, locked_terms_as_pairs=_locked(terms, batch))
    try:
        out = provider.generate_json(task="localize", tier="hard" if notes else "bulk", system=system, prompt=prompt, schema=LocalizeOut)
    except InvalidOutput:
        return {}
    wanted = {path for path, _ in batch}
    return {i.id: nfc(" ".join(strip_markers(i.text).split())) for i in out.items if i.id in wanted and i.text.strip()}


def _review(provider: LlmProvider, language: str, batch: list[tuple[str, str]], made: dict[str, str]) -> dict[str, str]:
    items = [{"id": path, "en": english, "text": made[path]} for path, english in batch]
    system, prompt = prompts.render("localize_check", language, {"items": items})
    try:
        out = provider.generate_json(task="localize_check", tier="hard", system=system, prompt=prompt, schema=LocalizeCheckOut)
    except InvalidOutput:
        return {}
    return {p.id: p.problem for p in out.problems if p.id in made and p.problem.strip()}


def localize(provider: LlmProvider, draft: dict, language: str, data_dir: Path | None = None,
             tick: Callable[[float], None] = lambda f: None) -> tuple[dict, list[str]]:
    """Make what is missing or out of date. Returns (the draft with translations[language] changed, the paths made)."""
    class_language = draft["content"]["targetLanguage"]
    if language == "en" or (language != class_language and class_language != "en" and missing_keys(draft)):
        raise NotReady("Finish the English of the chapter first. Other languages are made from it.")
    source = _source(draft, language)
    if not source:
        raise NotReady("There is nothing to make in this language yet: the class language only needs the voice lesson.")
    have = dict((draft.get("translations") or {}).get(language) or {})
    strings, froms = dict(have.get("strings") or {}), dict(have.get("from") or {})
    flags = dict(have.get("flags") or {})
    wanted = todo(draft, language)
    known = memory(data_dir, language)
    made = {path: nfc(known[source[path]]) for path in wanted if known.get(source[path], "").strip()}
    # The key words come first, so that every later line uses the same ones.
    words = [p for p in wanted if p not in made and p.startswith("glossary/") and p.endswith("/localized")]
    rest = [p for p in wanted if p not in made and p not in words]
    terms = {english: {**strings, **made}[path] for path, english in source.items()
             if path.startswith("glossary/") and path.endswith("/localized") and path in {**strings, **made}}
    asked: list[tuple[str, str]] = []
    batches = [words[i:i + BATCH] for i in range(0, len(words), BATCH)] + [rest[i:i + BATCH] for i in range(0, len(rest), BATCH)]
    for number, paths in enumerate(batches):
        batch = [(p, source[p]) for p in paths]
        out = _ask(provider, language, batch, terms, {})
        made.update(out)
        asked += [(p, e) for p, e in batch if p in out]
        terms.update({source[p]: out[p] for p in paths if p in out and p.startswith("glossary/") and p.endswith("/localized")})
        tick(0.6 * (number + 1) / len(batches))
    # Check in code, then by a second model; fix only the lines with a problem.
    doubts = {path: "; ".join(found) for path, english in asked if (found := problems(english, made[path], language))}
    for start in range(0, len(asked), BATCH):
        for path, problem in _review(provider, language, asked[start:start + BATCH], made).items():
            doubts[path] = "; ".join(x for x in (doubts.get(path), problem) if x)
        tick(0.6 + 0.3 * min(1.0, (start + BATCH) / len(asked)))
    for _ in range(FIX_ROUNDS):
        if not doubts:
            break
        bad = [(p, source[p]) for p in doubts]
        fixed: dict[str, str] = {}
        for start in range(0, len(bad), BATCH):
            fixed.update(_ask(provider, language, bad[start:start + BATCH], terms, doubts))
        made.update(fixed)
        again = [(p, e) for p, e in bad if p in fixed]
        left = {p: "; ".join(found) for p, e in again if (found := problems(e, made[p], language))}
        for start in range(0, len(again), BATCH):
            left.update(_review(provider, language, again[start:start + BATCH], made))
        doubts = left | {p: doubts[p] for p, _ in bad if p not in fixed}
    for path, text in made.items():
        strings[path], froms[path] = text, made_from(source[path])
        flags.pop(path, None)
    flags.update({p: f"Please check: {why}" for p, why in doubts.items() if p in strings})
    # Lines of items that are gone are dropped.
    have.update(strings={p: v for p, v in strings.items() if p in source}, **{"from": {p: v for p, v in froms.items() if p in source}})
    flags = {p: v for p, v in flags.items() if p in source}
    have.pop("flags", None)
    if flags:
        have["flags"] = flags
    if made:
        have.pop("checked", None)  # new text the teacher has not read
    draft = dict(draft)
    draft["translations"] = {**(draft.get("translations") or {}), language: have}
    tick(1.0)
    return draft, list(made)


def add_languages(provider: LlmProvider, draft: dict, languages: list[str], data_dir: Path | None = None,
                  tick: Callable[[float], None] = lambda f: None) -> dict:
    """The languages the teacher chose when making the chapter, and the class language's words of the audio lesson. A
    language that cannot be made now is still listed, with its lines missing, so the teacher sees it and can make it later:
    the draft itself never fails because of this."""
    own = draft["content"]["targetLanguage"]
    wanted = [c for c in dict.fromkeys(languages) if c not in ("en", own)]
    if draft.get("lesson") and own != "en":
        wanted.insert(0, own)
    for number, code in enumerate(wanted):
        try:
            draft, _ = localize(provider, draft, code, data_dir, lambda f, at=number: tick((at + f) / len(wanted)))
        except (NotReady, QuotaExhausted, UpstreamUnavailable):
            pass
        translations = dict(draft.get("translations") or {})
        translations.setdefault(code, {"strings": {}, "from": {}})
        draft = {**draft, "translations": translations}
    return draft


# ---------------------------------------------------------------- what goes into the pack

def pack_language(draft: dict, language: str) -> dict:
    """media/lang.<code>.json: the chapter's text in one more language, with the same ids."""
    strings = draft["translations"][language]["strings"]
    text = fill(view(draft, language), strings)
    terms = [{"id": t["id"], "en": t["en"], "localized": strings.get(f"glossary/{t['id']}/localized", t["en"])} for t in draft["glossary"]["terms"]]
    for s in text["sentences"]:
        for level in ("standard", "simple"):
            s[level] = with_markers(s[level], terms)
    for level in ("text",):
        if text["summary"].get(level):
            text["summary"][level] = with_markers(text["summary"][level], terms)
    return {
        "schemaVersion": "1.0", "chapterId": draft["chapterId"], "language": language, "title": text["title"]["title"],
        "content": {k: text[k] for k in ("sentences", "pages", "figures", "equations") if text[k]},
        "study": {"summary": text["summary"], **{k: text[k] for k in ("flashcards", "quiz", "workedExamples", "comparisonTables")}},
        "glossary": {"terms": text["glossary"]}, "mindmap": {"nodes": text["mindmap"]}, "qa": {"items": text["qa"]},
    }


def lesson_in(draft: dict, language: str) -> dict:
    """draft.lesson with its words in this language, ready to be recorded."""
    strings = draft["translations"][language]["strings"]
    lesson = draft["lesson"]

    def line(ln: dict) -> dict:
        return {**ln, "text": strings.get(f"lesson/{ln['id']}/text", ln["text"])}

    return {**lesson, "speakers": {who: strings.get(f"speakers/{who}", name) for who, name in lesson["speakers"].items()},
            "topics": [{**t, "title": strings.get(f"topics/{t['id']}/title", t["title"]), "lines": [line(x) for x in t["lines"]],
                        "again": [line(x) for x in t["again"]]} for t in lesson["topics"]]}
