"""Rule-based English sentence splitter (deterministic, no model)."""
import re

_ABBREVIATIONS = {
    "dr", "mr", "mrs", "ms", "prof", "fig", "figs", "eq", "eqs", "vs", "no", "nos", "approx", "st",
    "sr", "jr", "cf", "vol", "ca", "sec", "ch", "pp", "viz", "al",
}
_END = re.compile(r"([.!?\u2026]+[\"')\]\u201d\u2019]*|\u0964)(\s+)")


def _is_abbreviation(chunk: str) -> bool:
    match = re.search(r"(\S+?)\.+[\"')\]]*$", chunk)
    if not match:
        return False
    token = match.group(1).lstrip("(\"'[")
    low = token.lower()
    if low in _ABBREVIATIONS or re.fullmatch(r"[A-Z]", token) or re.fullmatch(r"(?:[a-z]\.)+[a-z]", low):
        return True
    return bool(re.fullmatch(r"\d{1,2}", token)) and len(chunk.strip()) == len(token) + 1


def split_sentences(text: str) -> list[str]:
    text = " ".join(text.split())
    out: list[str] = []
    start = 0
    for m in _END.finditer(text):
        end = m.end(1)
        nxt = text[m.end(): m.end() + 1]
        terminator = m.group(1)
        if terminator == "\u0964" or (nxt and not nxt.islower() and not (
            terminator.startswith(".") and _is_abbreviation(text[start:end])
        )):
            out.append(text[start:end])
            start = m.end()
    tail = text[start:].strip()
    if tail:
        out.append(tail)
    return [s for s in out if s]
