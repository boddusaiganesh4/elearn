"""P2: glossary candidates. Locked terms from the request are copied as locked and never re-translated."""
from app.llm import prompts
from app.llm.adapter import LlmProvider
from app.llm.schemas import GlossaryOut
from app.util.ids import slugify, unique_slug
from app.util.nfc import nfc
from app.util.terms import english_term_in

MAX_TERMS = 30


def build_glossary(provider: LlmProvider, language: str, paragraphs: list[dict], locked: list[dict],
                   chapter_id: str) -> dict:
    """paragraphs: [{id, text}] English source text. Returns a glossary.json object."""
    data = {"locked": locked, "paragraphs": [p["id"] for p in paragraphs]}
    system, prompt = prompts.render("glossary", language, data, chapter=prompts.chapter_block(paragraphs),
                                    locked_terms_as_pairs=prompts.locked_pairs(locked))
    out = provider.generate_json(task="glossary", tier="bulk", system=system, prompt=prompt, schema=GlossaryOut)
    proposed = {t.en.strip().lower(): t for t in out.terms if t.en.strip() and t.localized.strip()}
    terms, taken = [], set()
    ordered = [(t["en"], t["localized"], True) for t in locked] + [(t.en, t.localized, False) for t in proposed.values()]
    seen: set[str] = set()
    for en, localized, is_locked in ordered:
        key = en.strip().lower()
        if key in seen or len(terms) >= MAX_TERMS:
            continue
        seen.add(key)
        cites = [p["id"] for p in paragraphs if english_term_in(p["text"], en.strip())]
        if not cites:  # a term the chapter never uses cannot cite a paragraph, so it cannot ship
            continue
        model = proposed.get(key)
        terms.append({
            "id": unique_slug(slugify(en, "term"), taken), "en": nfc(en.strip()),
            "localized": nfc(localized.strip()),
            "definition": nfc(model.definition.strip()) if model else "",
            "example": nfc(model.example.strip()) if model else "",
            "status": "locked" if is_locked else "proposed", "paragraphIds": cites,
        })
    return {"schemaVersion": "1.0", "chapterId": chapter_id, "glossaryVersion": 1, "terms": terms}
