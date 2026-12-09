"""Verification checks (a)-(e): numbers/units/formulae, equations, locked terms, back-translation; flags in plain English."""
from app.llm import prompts
from app.llm.adapter import LlmProvider
from app.llm.schemas import BackOut
from app.stages.flags import FlagBook
from app.util.numbers import digit_signature, number_problems, strip_markers
from app.util.terms import contains_term, english_term_in

BATCH = 8
CONFIDENCE = {"number_mismatch": 0.3, "term_not_locked": 0.5, "back_translation_diff": 0.5}


def _lower(sentence: dict, kind: str) -> None:
    sentence["status"] = "flagged"
    sentence["confidence"] = min(sentence.get("confidence", 1.0), CONFIDENCE[kind])


def check_numbers(content: dict, flags: FlagBook) -> None:
    for p in content["paragraphs"]:
        if p["kind"] == "equation":
            continue
        for s in p["sentences"]:
            for level in ("standard", "simple"):
                problems = number_problems(s["source"], s[level])
                if problems:
                    _lower(s, "number_mismatch")
                    flags.add("number_mismatch", f"The {level} text may have changed the original: {'; '.join(problems)}.",
                              sentence_id=s["id"])


def check_equations(content: dict, ids: dict, flags: FlagBook) -> None:
    raw_by_ref = {e["ref"]: e["raw"] for e in ids["equations"]}
    equations = {e["id"]: e for e in content.get("equations", [])}
    for p in content["paragraphs"]:
        if p["kind"] != "equation":
            continue
        eq = equations.get(p.get("equationId"))
        if eq is None:
            flags.add("equation_mismatch", "This equation could not be read from the page. Please enter it by hand.", paragraph_id=p["id"])
        elif digit_signature(raw_by_ref.get(p["equationId"], "")) != digit_signature(eq["latex"]):
            flags.add("equation_mismatch", "The numbers in the equation differ from the original page. Compare them.", paragraph_id=p["id"])


def check_locked_terms(content: dict, glossary: dict, flags: FlagBook) -> None:
    locked = [t for t in glossary["terms"] if t["status"] == "locked"]
    for p in content["paragraphs"]:
        for s in p["sentences"]:
            for t in locked:
                if not english_term_in(s["source"], t["en"]):
                    continue
                for level in ("standard", "simple"):
                    if not contains_term(s[level], t["localized"]):
                        _lower(s, "term_not_locked")
                        flags.add("term_not_locked", f"The {level} text does not use the locked term \"{t['localized']}\" for \"{t['en']}\".",
                                  sentence_id=s["id"])


def back_translate(provider: LlmProvider, language: str, content: dict, flags: FlagBook) -> None:
    items = [{"id": s["id"], "source": s["source"], "standard": strip_markers(s["standard"])}
             for p in content["paragraphs"] if p["kind"] != "equation" for s in p["sentences"]]
    by_id = {s["id"]: s for p in content["paragraphs"] for s in p["sentences"]}
    for start in range(0, len(items), BATCH):
        batch = items[start:start + BATCH]
        system, prompt = prompts.render("backtranslate", language, {"items": batch})
        out = provider.generate_json(task="backtranslate", tier="hard", system=system, prompt=prompt, schema=BackOut)
        for res in out.items:
            sentence = by_id.get(res.id)
            if sentence and not res.meaningPreserved:
                _lower(sentence, "back_translation_diff")
                reason = res.issue or "the meaning may have changed"
                flags.add("back_translation_diff", f"Translated back to English, this sentence reads differently: {reason}.",
                          sentence_id=res.id)


def run_verify(provider: LlmProvider, language: str, content: dict, glossary: dict, ids: dict, flags: FlagBook) -> None:
    check_numbers(content, flags)
    check_equations(content, ids, flags)
    check_locked_terms(content, glossary, flags)
    back_translate(provider, language, content, flags)
