"""English versions of the study material, glossary definitions and Q&A, for the studio's English switch.

Made after the class-language material is generated, from that material (two small calls). Matched to the items by id and
checked in code: an item the model skipped or changed the shape of is left out, and the studio then says English is not
available for it. A failure here never fails the draft. Set ENGLISH_STUDY=0 to skip it (saves the two calls per chapter).
"""
import os
from collections.abc import Callable

from app.llm import prompts
from app.llm.adapter import InvalidOutput, LlmProvider
from app.llm.schemas import EnglishOut
from app.util.nfc import nfc
from app.util.numbers import strip_markers


def enabled() -> bool:
    return os.environ.get("ENGLISH_STUDY", "1").strip().lower() not in {"0", "false", "no", "off"}


def _t(text: str | None) -> str:
    return nfc(" ".join(strip_markers(text or "").split()))


def _inputs(study: dict, qa: dict, glossary: dict) -> tuple[dict, dict]:
    """What the model is shown: the class-language text, markers removed, ids kept. Correct answers are not sent."""
    first = {
        "summary": {"text": _t(study["summary"]["text"])},
        "flashcards": [{"id": c["id"], "front": _t(c["front"]), "back": _t(c["back"])} for c in study["flashcards"]],
        "quiz": [{"id": q["id"], "stem": _t(q["stem"]), "hint": _t(q["hint"]), "explanation": _t(q["explanation"]),
                  "options": [{"id": o["id"], "text": _t(o["text"]), **({"ifChosen": _t(o["ifChosen"])} if o.get("ifChosen") else {})}
                              for o in q["options"]]} for q in study["quiz"]],
        "workedExamples": [{"id": w["id"], "title": _t(w["title"]), "steps": [_t(s) for s in w["steps"]]}
                           for w in study.get("workedExamples") or []],
        "comparisonTables": [{"id": x["id"], "title": _t(x["title"]), "columns": [_t(c) for c in x["columns"]],
                              "rows": [[_t(c) for c in r] for r in x["rows"]]} for x in study.get("comparisonTables") or []],
    }
    second = {
        "qa": [{"id": i["id"], "questions": [_t(q) for q in i["questions"]], "answer": _t(i["answer"])} for i in qa["items"]],
        "glossary": [{"id": g["id"], "definition": _t(g["definition"]), "example": _t(g["example"])}
                     for g in glossary["terms"] if g.get("definition")],
    }
    return first, second


def _ask(provider: LlmProvider, language: str, payload: dict, tick: Callable[[float], None]) -> EnglishOut | None:
    system, prompt = prompts.render("english_study", language, payload)
    try:
        out = provider.generate_json(task="english_study", tier="bulk", system=system, prompt=prompt, schema=EnglishOut)
    except InvalidOutput:
        out = None
    tick(1.0)
    return out


def _keep(items, wanted: dict[str, dict], build: Callable[[object, dict], dict | None]) -> list[dict]:
    out, seen = [], set()
    for item in items:
        src = wanted.get(item.id)
        if src is None or item.id in seen:
            continue
        built = build(item, src)
        if built:
            seen.add(item.id)
            out.append(built)
    return out


def generate_english(provider: LlmProvider, language: str, study: dict, qa: dict, glossary: dict) -> dict:
    """The draft's optional `english` object; {} when nothing usable came back."""
    if not enabled() or language == "en":
        return {}
    first_in, second_in = _inputs(study, qa, glossary)
    by_id = lambda key, src: {x["id"]: x for x in src[key]}  # noqa: E731
    english: dict = {}

    out = _ask(provider, language, first_in, lambda f: None)
    if out:
        if out.summary and _t(out.summary.text):
            english["summary"] = {"text": _t(out.summary.text)}
        cards = _keep(out.flashcards, by_id("flashcards", first_in),
                      lambda c, _s: {"id": c.id, "front": _t(c.front), "back": _t(c.back)} if _t(c.front) and _t(c.back) else None)
        if cards:
            english["flashcards"] = cards

        def quiz(q, src):
            ids = [o["id"] for o in src["options"]]
            if not _t(q.stem) or [o.id for o in q.options] != ids or any(not _t(o.text) for o in q.options):
                return None
            options = [{"id": o.id, "text": _t(o.text), **({"ifChosen": _t(o.ifChosen)} if _t(o.ifChosen) else {})} for o in q.options]
            return {"id": q.id, "stem": _t(q.stem), "options": options, "hint": _t(q.hint), "explanation": _t(q.explanation)}
        items = _keep(out.quiz, by_id("quiz", first_in), quiz)
        if items:
            english["quiz"] = items
        examples = _keep(out.workedExamples, by_id("workedExamples", first_in),
                         lambda w, s: {"id": w.id, "title": _t(w.title), "steps": [_t(x) for x in w.steps]}
                         if _t(w.title) and len(w.steps) == len(s["steps"]) else None)
        if examples:
            english["workedExamples"] = examples
        tables = _keep(out.comparisonTables, by_id("comparisonTables", first_in),
                       lambda x, s: {"id": x.id, "title": _t(x.title), "columns": [_t(c) for c in x.columns],
                                     "rows": [[_t(c) for c in r] for r in x.rows]}
                       if len(x.columns) == len(s["columns"]) and len(x.rows) == len(s["rows"])
                       and all(len(r) == len(s["columns"]) for r in x.rows) else None)
        if tables:
            english["comparisonTables"] = tables

    out = _ask(provider, language, second_in, lambda f: None) if second_in["qa"] or second_in["glossary"] else None
    if out:
        items = _keep(out.qa, by_id("qa", second_in),
                      lambda i, s: {"id": i.id, "questions": [_t(q) for q in i.questions], "answer": _t(i.answer)}
                      if _t(i.answer) and len(i.questions) == len(s["questions"]) else None)
        if items:
            english["qa"] = items
        terms = _keep(out.glossary, by_id("glossary", second_in),
                      lambda g, _s: {"id": g.id, "definition": _t(g.definition), **({"example": _t(g.example)} if _t(g.example) else {})}
                      if _t(g.definition) else None)
        if terms:
            english["glossary"] = terms
    return english
