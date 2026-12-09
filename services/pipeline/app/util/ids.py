"""Id helpers: slugs, paragraph ids, sentence ids."""
import re
import unicodedata

SLUG_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def slugify(text: str, fallback: str = "item", max_len: int = 64) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")[:max_len].strip("-")
    return slug or fallback


def unique_slug(base: str, taken: set[str], max_len: int = 64) -> str:
    """Return a slug not in `taken` (and add it). Suffix -2, -3 ... on collisions."""
    base = slugify(base, max_len=max_len - 4)
    slug, n = base, 2
    while slug in taken:
        slug = f"{base}-{n}"
        n += 1
    taken.add(slug)
    return slug


def paragraph_id(n: int) -> str:
    return f"p{n:03d}"


def sentence_id(pid: str, n: int) -> str:
    if n > 99:
        raise ValueError("a paragraph holds at most 99 sentences")
    return f"{pid}.s{n:02d}"
