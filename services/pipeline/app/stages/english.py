"""The chapter in English, beside the class language (plan phase 9).

The book's own English (sentences[].source) is English Standard. This module writes the rest: Simple English for every
sentence, and English versions of the study material, glossary meanings, prepared answers, mind map, page titles, figure
descriptions and spoken equations, all matched to the class-language items by id. The studio keeps them in draft.english
for the teacher to check; the pack carries them only when checked and complete (publishable).

Everything is checked in code: an item the model skipped or changed the shape of is left out, and the studio shows it as
missing. While a draft is being made, a failure here never fails or pauses the job. Set ENGLISH_STUDY=0 to skip it.
"""
import copy
import os
from collections.abc import Callable

from app.llm import prompts
from app.llm.adapter import InvalidOutput, LlmProvider, QuotaExhausted, UpstreamUnavailable
from app.llm.schemas import EnglishOut, EnglishSimpleOut
from app.util.nfc import nfc
from app.util.numbers import number_problems, strip_markers

BATCH = 20
# The lists of draft.english; "summary" is the one section that is a single object. Keys are "section:id".
STUDY_SECTIONS = ("flashcards", "quiz", "workedExamples", "comparisonTables")
OTHER_SECTIONS = ("qa", "glossary", "mindmap", "pages", "figures", "equations")
LISTS = ("sentences", *STUDY_SECTIONS, *OTHER_SECTIONS)


def enabled() -> bool:
    return os.environ.get("ENGLISH_STUDY", "1").strip().lower() not in {"0", "false", "no", "off"}


def _t(text: str | None) -> str:
    return nfc(" ".join(strip_markers(text or "").split()))


def _cut(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _key(section: str, item: dict) -> str:
    return f"{section}:{item['n'] if section == 'pages' else item['id']}"


def _items(draft: dict) -> dict[str, list[dict]]:
    """Every class-language item that needs English, per section of draft.english."""
    content, study = draft["content"], draft["study"]
    return {
        "sentences": [s for p in content["paragraphs"] if p["kind"] != "equation" for s in p["sentences"]],
        "flashcards": study["flashcards"],
        "quiz": study["quiz"],
        "workedExamples": study.get("workedExamples") or [],
        "comparisonTables": study.get("comparisonTables") or [],
        "qa": draft["qa"]["items"],
        "glossary": [g for g in draft["glossary"]["terms"] if g.get("definition")],
        "mindmap": draft["mindmap"]["nodes"],
        "pages": content.get("pages", []),
        "figures": content.get("figures", []),
        "equations": content.get("equations", []),
    }


def _shape(section: str, item: dict) -> dict:
    """The item's class-language text, laid out like its English entry. The studio has the same table (lib/english.ts)."""
    if section == "sentences":
        return {"simple": item["source"]}
    if section == "quiz":
        return {"stem": item["stem"], "hint": item["hint"], "explanation": item["explanation"],
                "options": [{"id": o["id"], "text": o["text"], "ifChosen": o.get("ifChosen", "")} for o in item["options"]]}
    fields = {"flashcards": ("front", "back"), "workedExamples": ("title", "steps"), "comparisonTables": ("title", "columns", "rows"),
              "qa": ("questions", "answer"), "glossary": ("definition", "example"), "mindmap": ("label", "definition", "example"),
              "pages": ("title",), "figures": ("alt", "longDescription"), "equations": ("spoken",)}
    return {k: item.get(k, "") for k in fields[section]}


def _covers(want, got) -> bool:
    """Every piece of class-language text has English in the same place; option ids match exactly."""
    if isinstance(want, str):
        return not want.strip() or (isinstance(got, str) and bool(got.strip()))
    if isinstance(want, list):
        return isinstance(got, list) and len(got) == len(want) and all(map(_covers, want, got))
    return isinstance(got, dict) and all(got.get(k) == v if k == "id" else _covers(v, got.get(k)) for k, v in want.items())


def _fits(section: str, item: dict, english: dict) -> bool:
    return _covers(_shape(section, item), english)


def _english_by_key(english: dict) -> dict[str, dict]:
    return {_key(section, e): e for section in LISTS for e in english.get(section, [])}


def missing_keys(draft: dict) -> list[str]:
    english = draft.get("english") or {}
    have = _english_by_key(english)
    missing = [] if english.get("summary") else ["summary"]
    for section, items in _items(draft).items():
        for item in items:
            key = _key(section, item)
            if key not in have or not _fits(section, item, have[key]):
                missing.append(key)
    return missing


def publishable(draft: dict) -> bool:
    """The teacher checked it, nothing changed since and nothing is missing."""
    english = draft.get("english") or {}
    return (draft["content"]["targetLanguage"] != "en" and bool(english.get("checked")) and not english.get("stale")
            and not missing_keys(draft))


def pack_parts(draft: dict) -> dict:
    """content, glossary, study, mindmap and qa as the pack writes them: English inside, or no trace of it."""
    parts = {name: copy.deepcopy(draft[name]) for name in ("content", "glossary", "study", "mindmap", "qa")}
    content = parts["content"]
    for doc in parts.values():
        doc.pop("english", None)
    for p in content["paragraphs"]:
        for s in p["sentences"]:
            s.pop("sourceSimple", None)
    if not publishable(draft):
        return parts

    english = draft["english"]
    have = _english_by_key(english)
    wanted = {section: [have[_key(section, item)] for item in items] for section, items in _items(draft).items()}
    simple = {e["id"]: e["simple"] for e in wanted["sentences"]}
    for p in content["paragraphs"]:
        for s in p["sentences"]:
            if s["id"] in simple:
                s["sourceSimple"] = simple[s["id"]]
    content["english"] = {k: wanted[k] for k in ("pages", "figures", "equations") if wanted[k]}
    parts["study"]["english"] = {"summary": english["summary"], **{k: wanted[k] for k in STUDY_SECTIONS}}
    parts["glossary"]["english"] = {"terms": wanted["glossary"]}
    parts["mindmap"]["english"] = {"nodes": wanted["mindmap"]}
    parts["qa"]["english"] = {"items": wanted["qa"]}
    return parts


def _inputs(draft: dict, wanted: set[str]) -> tuple[list[dict], dict, dict]:
    """What the model is shown: only the wanted items, markers removed, ids kept. Correct answers are not sent."""
    items = {section: [i for i in values if _key(section, i) in wanted] for section, values in _items(draft).items()}
    sentences = [{"id": s["id"], "source": _t(s["source"])} for s in items["sentences"]]
    first = {
        "flashcards": [{"id": c["id"], "front": _t(c["front"]), "back": _t(c["back"])} for c in items["flashcards"]],
        "quiz": [{"id": q["id"], "stem": _t(q["stem"]), "hint": _t(q["hint"]), "explanation": _t(q["explanation"]),
                  "options": [{"id": o["id"], "text": _t(o["text"]), **({"ifChosen": _t(o["ifChosen"])} if o.get("ifChosen") else {})}
                              for o in q["options"]]} for q in items["quiz"]],
        "workedExamples": [{"id": w["id"], "title": _t(w["title"]), "steps": [_t(s) for s in w["steps"]]} for w in items["workedExamples"]],
        "comparisonTables": [{"id": x["id"], "title": _t(x["title"]), "columns": [_t(c) for c in x["columns"]],
                              "rows": [[_t(c) for c in r] for r in x["rows"]]} for x in items["comparisonTables"]],
    }
    if "summary" in wanted:
        first["summary"] = {"text": _t(draft["study"]["summary"]["text"])}
    second = {
        "qa": [{"id": i["id"], "questions": [_t(q) for q in i["questions"]], "answer": _t(i["answer"])} for i in items["qa"]],
        "glossary": [{"id": g["id"], "definition": _t(g["definition"]), "example": _t(g.get("example"))} for g in items["glossary"]],
        "mindmap": [{"id": n["id"], "label": _t(n["label"]), **{k: _t(n[k]) for k in ("definition", "example") if n.get(k)}}
                    for n in items["mindmap"]],
        "pages": [{"id": str(p["n"]), "title": _t(p["title"])} for p in items["pages"]],
        "figures": [{"id": f["id"], "alt": _t(f["alt"]), "longDescription": _t(f["longDescription"])} for f in items["figures"]],
        "equations": [{"id": e["id"], "spoken": [_t(x) for x in e["spoken"]]} for e in items["equations"]],
    }
    return sentences, {k: v for k, v in first.items() if v}, {k: v for k, v in second.items() if v}


def _keep(items, wanted: list[dict], build: Callable[[object, dict], dict | None]) -> list[dict]:
    by_id = {x["id"]: x for x in wanted}
    out, seen = [], set()
    for item in items:
        src = by_id.get(item.id)
        if src is None or item.id in seen:
            continue
        built = build(item, src)
        if built:
            seen.add(item.id)
            out.append(built)
    return out


def _quiz(q, src):
    ids = [o["id"] for o in src["options"]]
    if not _t(q.stem) or [o.id for o in q.options] != ids or any(not _t(o.text) for o in q.options):
        return None
    options = [{"id": o.id, "text": _t(o.text), **({"ifChosen": _t(o.ifChosen)} if _t(o.ifChosen) else {})} for o in q.options]
    return {"id": q.id, "stem": _t(q.stem), "options": options, "hint": _t(q.hint), "explanation": _t(q.explanation)}


def _table(x, src):
    if len(x.columns) != len(src["columns"]) or len(x.rows) != len(src["rows"]) or any(len(r) != len(src["columns"]) for r in x.rows):
        return None
    return {"id": x.id, "title": _t(x.title), "columns": [_t(c) for c in x.columns], "rows": [[_t(c) for c in r] for r in x.rows]}


def _node(n, src):
    if not _t(n.label) or any(src.get(k) and not _t(getattr(n, k)) for k in ("definition", "example")):
        return None
    return {"id": n.id, "label": _cut(_t(n.label), 60), **{k: _t(getattr(n, k)) for k in ("definition", "example") if src.get(k)}}


BUILD: dict[str, Callable] = {
    "flashcards": lambda c, _s: {"id": c.id, "front": _t(c.front), "back": _t(c.back)} if _t(c.front) and _t(c.back) else None,
    "quiz": _quiz,
    "workedExamples": lambda w, s: ({"id": w.id, "title": _t(w.title), "steps": [_t(x) for x in w.steps]}
                                    if _t(w.title) and len(w.steps) == len(s["steps"]) else None),
    "comparisonTables": _table,
    "qa": lambda i, s: ({"id": i.id, "questions": [_t(q) for q in i.questions], "answer": _t(i.answer)}
                        if _t(i.answer) and len(i.questions) == len(s["questions"]) else None),
    "glossary": lambda g, _s: ({"id": g.id, "definition": _t(g.definition), **({"example": _t(g.example)} if _t(g.example) else {})}
                               if _t(g.definition) else None),
    "mindmap": _node,
    "pages": lambda p, _s: {"id": p.id, "title": _cut(_t(p.title), 120)} if _t(p.title) else None,
    "figures": lambda f, _s: ({"id": f.id, "alt": _cut(_t(f.alt), 125), "longDescription": _t(f.longDescription)}
                              if _t(f.alt) and _t(f.longDescription) else None),
    "equations": lambda e, _s: {"id": e.id, "spoken": [_t(x) for x in e.spoken]} if e.spoken and all(_t(x) for x in e.spoken) else None,
}


def _ask(provider: LlmProvider, language: str, task: str, payload: dict, schema):
    system, prompt = prompts.render(task, language, payload)
    try:
        return provider.generate_json(task=task, tier="bulk", system=system, prompt=prompt, schema=schema)
    except InvalidOutput:
        return None


def _write(provider: LlmProvider, draft: dict, wanted: set[str], english: dict) -> None:
    """Ask for the wanted items and add what came back to `english`, call by call."""
    language = draft["content"]["targetLanguage"]
    sentences, first, second = _inputs(draft, wanted)
    for payload, sections in ((first, STUDY_SECTIONS), (second, OTHER_SECTIONS)):
        if not payload:
            continue
        out = _ask(provider, language, "english_study", payload, EnglishOut)
        if not out:
            continue
        if "summary" in payload and out.summary and _t(out.summary.text):
            english["summary"] = {"text": _t(out.summary.text)}
        for section in sections:
            items = _keep(getattr(out, section), payload.get(section, []), BUILD[section])
            if section == "pages":
                items = [{"n": int(p["id"]), "title": p["title"]} for p in items]
            if items:
                english[section] = items
    for start in range(0, len(sentences), BATCH):
        batch = sentences[start:start + BATCH]
        out = _ask(provider, language, "english_simple", {"sentences": batch}, EnglishSimpleOut)
        if not out:
            continue
        # A Simple English sentence that lost a number, unit or formula is left for the teacher to write.
        kept = _keep(out.items, batch,
                     lambda i, s: {"id": i.id, "simple": _t(i.text)} if _t(i.text) and not number_problems(s["source"], i.text) else None)
        if kept:
            english.setdefault("sentences", []).extend(kept)


def generate_english(provider: LlmProvider, draft: dict) -> dict:
    """The `english` object of a new draft; {} when nothing came back. Never fails or pauses the draft."""
    if not enabled() or draft["content"]["targetLanguage"] == "en":
        return {}
    english: dict = {}
    try:
        _write(provider, draft, set(missing_keys(draft)), english)
    except (QuotaExhausted, UpstreamUnavailable):
        pass  # what is missing can be made later from the studio
    return english


def update_english(provider: LlmProvider, draft: dict) -> tuple[dict, list[str]]:
    """Write what is missing or out of date. Returns (the draft with its english changed, the keys that were made)."""
    draft = copy.deepcopy(draft)
    english = draft.get("english") or {}
    stale = set(english.get("stale", []))
    wanted = set(missing_keys(draft)) | stale
    new: dict = {}
    if wanted:
        _write(provider, draft, wanted, new)
    made = (["summary"] if "summary" in new else []) + list(_english_by_key(new))
    if "summary" in new:
        english["summary"] = new["summary"]
    for section in LISTS:
        merged = {_key(section, e): e for e in english.get(section, [])} | {_key(section, e): e for e in new.get(section, [])}
        # in the order of the class-language items, without English for items that are gone
        ordered = [merged[_key(section, i)] for i in _items(draft)[section] if _key(section, i) in merged]
        if ordered:
            english[section] = ordered
        else:
            english.pop(section, None)
    left = [k for k in english.get("stale", []) if k not in made]
    if left:
        english["stale"] = left
    else:
        english.pop("stale", None)
    if made:
        english.pop("checked", None)  # new text the teacher has not read
    if english:
        draft["english"] = english
    return draft, made
