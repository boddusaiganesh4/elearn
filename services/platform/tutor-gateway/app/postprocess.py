"""Mandatory post-processing of model output (Ref 05 section 4): never trust the model's ids, language or length."""
from __future__ import annotations

import logging
import unicodedata
from dataclasses import dataclass, field

from .llm import TutorModelOutput
from .obs import log
from .prompts import not_grounded_message
from .retrieve import MARKER_RE, ChapterData, Paragraph, strip_markers

MAX_ANSWER_CHARS = 1500
MAX_FOLLOW_UPS = 2
MAX_FOLLOW_UP_CHARS = 200
MIN_SCRIPT_SHARE = 0.5
SCRIPT_RANGES = {
    "en": (0x0041, 0x024F),
    "hi": (0x0900, 0x097F), "mr": (0x0900, 0x097F), "bn": (0x0980, 0x09FF), "as": (0x0980, 0x09FF),
    "pa": (0x0A00, 0x0A7F), "gu": (0x0A80, 0x0AFF), "or": (0x0B00, 0x0B7F), "ta": (0x0B80, 0x0BFF),
    "te": (0x0C00, 0x0C7F), "kn": (0x0C80, 0x0CFF), "ml": (0x0D00, 0x0D7F),
}
SENTENCE_ENDS = "।.?!"


@dataclass(frozen=True)
class Outcome:
    grounded: bool
    answer: str
    paragraph_ids: list[str] = field(default_factory=list)
    follow_ups: list[str] = field(default_factory=list)
    from_model: bool = False  # only answers that cost a model call are worth caching


def not_grounded(language: str, *, from_model: bool = False) -> Outcome:
    return Outcome(False, not_grounded_message(language), from_model=from_model)


def script_matches(text: str, language: str) -> bool:
    """True when most letters of the answer (markers reduced to their shown text) are in the language's script."""
    bounds = SCRIPT_RANGES.get(language)
    if bounds is None:
        return True
    letters = [c for c in strip_markers(text) if c.isalpha() or unicodedata.category(c).startswith("M")]
    if not letters:
        return True
    inside = sum(1 for c in letters if bounds[0] <= ord(c) <= bounds[1])
    return inside / len(letters) >= MIN_SCRIPT_SHARE


def drop_unknown_markers(text: str, term_ids: frozenset[str]) -> str:
    """[[id|shown]] stays only when the chapter really uses that term id; otherwise only the shown text is kept."""
    return MARKER_RE.sub(lambda m: m.group(0) if m.group(1) in term_ids else m.group(2), text)


def truncate(text: str, limit: int = MAX_ANSWER_CHARS) -> str:
    """Cut at a sentence end below the limit, never inside a [[marker]]."""
    if len(text) <= limit:
        return text
    cut = text[:limit]
    ends = max(cut.rfind(c) for c in SENTENCE_ENDS)
    cut = cut[: ends + 1] if ends > limit // 2 else cut
    if cut.rfind("[[") > cut.rfind("]]"):
        cut = cut[: cut.rfind("[[")]
    return cut.rstrip()


def clean_follow_ups(items: list[str]) -> list[str]:
    cleaned = [" ".join(i.split())[:MAX_FOLLOW_UP_CHARS] for i in items if i and i.strip()]
    return list(dict.fromkeys(cleaned))[:MAX_FOLLOW_UPS]


def finalize(output: TutorModelOutput, retrieved: list[Paragraph], chapter: ChapterData, language: str) -> Outcome:
    """Turn model output into the answer, or into the fixed refusal, in `language`. Costs no further model call."""
    allowed = {p.id for p in retrieved}
    ids = [i for i in dict.fromkeys(output.paragraph_ids) if i in allowed]
    invented = len(output.paragraph_ids) - len([i for i in output.paragraph_ids if i in allowed])
    if invented:
        log(logging.WARNING, "dropped paragraph ids that were not retrieved", count=invented)
    answer = output.answer.strip()
    if not output.grounded or not ids or not answer:
        return not_grounded(language, from_model=True)
    answer = truncate(drop_unknown_markers(unicodedata.normalize("NFC", answer), chapter.term_ids))
    if not script_matches(answer, language):
        log(logging.WARNING, "answer is not in the chapter language, refusing", language=language)
        return not_grounded(language, from_model=True)
    return Outcome(True, answer, ids, clean_follow_ups(output.follow_ups), from_model=True)
