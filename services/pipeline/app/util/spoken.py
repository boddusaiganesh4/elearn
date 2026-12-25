"""Numbers as they are said ("twenty centimetres", "3.5"), so a script for the ear can be compared with the book."""
import re

_ONES = {w: n for n, w in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split())}
_TENS = {w: 10 * n for n, w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split(), start=2)}
_BIG = {"hundred": 100, "thousand": 1_000, "lakh": 100_000, "million": 1_000_000, "crore": 10_000_000, "billion": 1_000_000_000}
_TOKEN = re.compile(r"\d+(?:,\d+)*(?:\.\d+)?|[a-z]+|[,;:.?!]")  # a mark ends a number: "two, three"


def _digits(token: str) -> float:
    return float(token.replace(",", ""))


def _decimals(tokens: list[str], i: int) -> tuple[str, int]:
    """The digits said one by one after "point"."""
    out = ""
    while i < len(tokens) and _ONES.get(tokens[i], 10) < 10:
        out += str(_ONES[tokens[i]])
        i += 1
    return out, i


def spoken_numbers(text: str) -> set[float]:
    """Every number in the text, written in digits or in words."""
    tokens = _TOKEN.findall(text.lower().replace("-", " "))
    found: set[float] = set()
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok[0].isdigit():
            value = _digits(tok)
            i += 1
            while i < len(tokens) and tokens[i] in _BIG:
                value *= _BIG[tokens[i]]
                i += 1
            found.add(value)
            continue
        if tok not in _ONES and tok not in _TENS:
            i += 1
            continue
        total = part = 0.0
        last = None  # "ones" or "tens": "two three" is two numbers, "twenty three" is one
        while i < len(tokens):
            tok = tokens[i]
            if tok in _ONES and last != "ones" and not (last == "tens" and _ONES[tok] > 9):
                part, last = part + _ONES[tok], "ones"
            elif tok in _TENS and last is None:
                part, last = part + _TENS[tok], "tens"
            elif tok in _BIG:
                if tok == "hundred":
                    part = (part or 1) * 100
                else:
                    total, part = total + (part or 1) * _BIG[tok], 0.0
                last = None
            elif not (tok == "and" and last is None and i + 1 < len(tokens) and (tokens[i + 1] in _ONES or tokens[i + 1] in _TENS)):
                break
            i += 1
        value = total + part
        if i < len(tokens) and tokens[i] == "point":
            decimals, after = _decimals(tokens, i + 1)
            if decimals:
                value, i = value + float(f"0.{decimals}"), after
        found.add(value)
    return found
