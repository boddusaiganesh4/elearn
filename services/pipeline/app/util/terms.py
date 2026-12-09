"""Glossary marker insertion. Done in code, never by the model (Ref 04)."""
import re
import unicodedata

from app.util.nfc import nfc

_MARKER = re.compile(r"\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\|([^\]]+)\]\]")


def strip_markers(text: str) -> str:
    return _MARKER.sub(r"\2", text)


def _is_word_char(ch: str) -> bool:
    return unicodedata.category(ch)[0] in "LMN" or ch in "\u200c\u200d_"


def _term_pattern(localized: str) -> re.Pattern:
    body = re.escape(localized)
    if localized.isascii():  # Latin-script terms need word boundaries; Indic scripts are matched as substrings
        return re.compile(rf"(?<![A-Za-z0-9]){body}(?![A-Za-z0-9])", re.IGNORECASE)
    return re.compile(body)


def contains_term(text: str, localized: str) -> bool:
    return bool(_term_pattern(nfc(localized)).search(strip_markers(text)))


def insert_markers(text: str, terms: list[dict]) -> str:
    """Wrap each occurrence of a term's localized string as [[termId|display]].

    Existing markers are first reduced to plain text, so the result is idempotent.
    Longer terms win over shorter ones that overlap them.
    """
    text = nfc(strip_markers(text))
    spans: list[tuple[int, int, str]] = []
    for term in sorted(terms, key=lambda t: len(t["localized"]), reverse=True):
        localized = nfc(term["localized"]).strip()
        if not localized or "]" in localized or "|" in localized:
            continue
        for m in _term_pattern(localized).finditer(text):
            if all(m.end() <= s or m.start() >= e for s, e, _ in spans):
                spans.append((m.start(), m.end(), term["id"]))
    out, pos = [], 0
    for start, end, term_id in sorted(spans):
        out.append(text[pos:start])
        out.append(f"[[{term_id}|{text[start:end]}]]")
        pos = end
    out.append(text[pos:])
    return "".join(out)


def english_term_in(text: str, en: str) -> bool:
    """True when the English term (or a simple plural) appears as a word in `text`."""
    return bool(re.search(rf"(?<![A-Za-z]){re.escape(en)}(?:s|es)?(?![A-Za-z])", text, re.IGNORECASE))
