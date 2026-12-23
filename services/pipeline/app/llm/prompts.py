"""Prompt templates live in prompts/*.md as `system text`, a line `=== PROMPT ===`, then the user prompt."""
import json
from functools import cache
from pathlib import Path

from app.config import LANGUAGE_NAMES

_DIR = Path(__file__).resolve().parent / "prompts"
_SEP = "=== PROMPT ==="


@cache
def _template(name: str) -> tuple[str, str]:
    system, _, prompt = (_DIR / f"{name}.md").read_text(encoding="utf-8").partition(_SEP)
    return system.strip(), prompt.strip()


def dumps(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def locked_pairs(locked: list[dict]) -> str:
    return "; ".join(f'"{t["en"]}" = "{t["localized"]}"' for t in locked) or "none"


def chapter_block(paragraphs: list[dict]) -> str:
    """Numbered paragraphs, one per line: [p001] text."""
    return "\n".join(f"[{p['id']}] {p['text']}" for p in paragraphs)


def render(name: str, language: str, data: dict, **values: str) -> tuple[str, str]:
    """Return (system, prompt). `data` goes on the DATA: line (the fake provider reads it)."""
    system, prompt = _template(name)
    fill = {"language": LANGUAGE_NAMES.get(language, language), "grade": "10", "retry_note": "",
            "card_count": "8 to 12", "quiz_count": "6 to 8",
            "data_json": dumps({"lang": language, **data}), **values}
    for key, value in fill.items():
        system = system.replace("{{" + key + "}}", value)
        prompt = prompt.replace("{{" + key + "}}", value)
    return system, prompt
