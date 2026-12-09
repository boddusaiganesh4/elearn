"""P1: translate and simplify in batches of at most 8 sentences, then insert glossary markers in code."""
import re
from collections.abc import Callable

from app.llm import prompts
from app.llm.adapter import InvalidOutput, LlmProvider
from app.llm.schemas import TranslateOut
from app.util.nfc import nfc
from app.util.terms import insert_markers, strip_markers

BATCH = 8
BASE_CONFIDENCE = 0.9
_ANY_MARKUP = re.compile(r"\[\[[^\]|]*\|([^\]]*)\]\]|\*\*|`")


def _plain(text: str) -> str:
    return nfc(" ".join(_ANY_MARKUP.sub(lambda m: m.group(1) or "", text).split()))


def _checker(expected: list[str]) -> Callable[[TranslateOut], None]:
    def check(out: TranslateOut) -> None:
        got = [i.id for i in out.items]
        if got != expected:
            raise ValueError(f"ids must be exactly {expected} in this order, got {got}")
        for item in out.items:
            if not item.standard.strip() or not item.simple.strip():
                raise ValueError(f"empty text for {item.id}")
    return check


def _translate_batch(provider, language, batch, previous, locked) -> dict[str, tuple[str, str] | None]:
    data = {"previous": previous, "sentences": [{"id": s["id"], "source": s["source"]} for s in batch], "locked": locked}
    system, prompt = prompts.render("translate", language, data, previous_sentence=previous or "(none)",
                                    locked_terms_as_pairs=prompts.locked_pairs(locked))
    out = provider.generate_json(task="translate", tier="bulk", system=system, prompt=prompt, schema=TranslateOut,
                                 check=_checker([s["id"] for s in batch]))
    return {i.id: (_plain(i.standard), _plain(i.simple)) for i in out.items}


def translate_sentences(provider: LlmProvider, language: str, sentences: list[dict], locked: list[dict],
                        tick: Callable[[float], None] = lambda f: None) -> dict[str, tuple[str, str] | None]:
    """sentences: [{id, source}] in reading order. Returns id -> (standard, simple), or None when the model failed.

    A batch that stays invalid after one repair is retried sentence by sentence; a sentence that still fails
    returns None and the caller keeps the English text, flagged for the teacher.
    """
    results: dict[str, tuple[str, str] | None] = {}
    for start in range(0, len(sentences), BATCH):
        batch = sentences[start:start + BATCH]
        previous = sentences[start - 1]["source"] if start else ""
        try:
            results.update(_translate_batch(provider, language, batch, previous, locked))
        except InvalidOutput:
            for k, single in enumerate(batch):
                prev = batch[k - 1]["source"] if k else previous
                try:
                    results.update(_translate_batch(provider, language, [single], prev, locked))
                except InvalidOutput:
                    results[single["id"]] = None
        tick(min(1.0, (start + BATCH) / len(sentences)))
    return results


def with_markers(text: str, terms: list[dict]) -> str:
    return insert_markers(text, terms) if terms else nfc(strip_markers(text))
