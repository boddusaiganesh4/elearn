"""Shared helpers for the evaluation scripts: JSONL in, JSON out, and the fake-row guard."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

SMALL_SAMPLE = 30
SMALL_SAMPLE_NOTE = "small sample; interpret with caution"


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    rows = []
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            rows.append(json.loads(line))
        except ValueError as exc:
            raise SystemExit(f"{path}:{number}: not valid JSON ({exc})") from exc
    return rows


def has_fake(rows: list[dict[str, Any]]) -> bool:
    """True when any row is marked as a made-up example (its note mentions FAKE)."""
    return any("fake" in str(row.get("note", "")).lower() for row in rows)


def write_json(result: dict[str, Any], out: Path | None) -> None:
    text = json.dumps(result, ensure_ascii=False, indent=2)
    if out:
        out.write_text(text + "\n", encoding="utf-8")
    else:
        sys.stdout.write(text + "\n")


def mean(values: list[float]) -> float | None:
    return round(sum(values) / len(values), 4) if values else None
