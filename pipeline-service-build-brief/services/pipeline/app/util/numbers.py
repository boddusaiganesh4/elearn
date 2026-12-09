"""Number, unit and formula preservation checks (translation must copy them unchanged)."""
import re
import unicodedata
from collections import Counter

_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
_UNITS = "mm|cm|km|kg|mg|ml|mL|Hz|Pa|min|°C|°F|m|g|l|L|s|h|K|N|J|W|V|A|%"
_UNIT = re.compile(rf"\d+(?:\.\d+)?\s?({_UNITS})(?![A-Za-z])")
_FORMULA = re.compile(r"\b(?:[A-Z][a-z]?\d*){2,}\b")
_MARKER = re.compile(r"\[\[[a-z0-9]+(?:-[a-z0-9]+)*\|([^\]]+)\]\]")


def strip_markers(text: str) -> str:
    """Replace [[termId|display]] with display (plain text for audio, search and checks)."""
    return _MARKER.sub(r"\1", text)


def ascii_digits(text: str) -> str:
    return "".join(str(unicodedata.digit(c)) if c.isdigit() and not c.isascii() else c for c in text)


def numbers_in(text: str) -> Counter:
    return Counter(_NUMBER.findall(ascii_digits(text)))


def units_in(text: str) -> Counter:
    return Counter(m.group(1) for m in _UNIT.finditer(text))


def formulae_in(text: str) -> set[str]:
    return {f for f in _FORMULA.findall(text) if any(c.isdigit() for c in f)}


def number_problems(source: str, target: str) -> list[str]:
    """Plain-English problems when numbers, units or formulae from `source` are missing in `target`."""
    target = strip_markers(target)
    problems: list[str] = []
    missing = numbers_in(source) - numbers_in(target)
    if missing:
        problems.append("number(s) missing or changed: " + ", ".join(sorted(missing)))
    missing_units = units_in(source) - units_in(ascii_digits(target))
    if missing_units:
        problems.append("unit(s) missing or changed: " + ", ".join(sorted(missing_units)))
    lost = sorted(f for f in formulae_in(source) if f not in target)
    if lost:
        problems.append("formula(e) missing or changed: " + ", ".join(lost))
    return problems


def digit_signature(text: str) -> Counter:
    """Digits of an equation, used to compare the raw source equation with the model's LaTeX."""
    return Counter(c for c in ascii_digits(text) if c.isdigit())
