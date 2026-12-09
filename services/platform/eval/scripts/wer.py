#!/usr/bin/env python3
"""Word error rate for spoken-question tests.

    python scripts/wer.py spoken.jsonl [--out wer.json]

Input JSONL rows: {reference, hypothesis} (optional id). Output: WER per item, the mean and n.
"""
from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

import jiwer
from common import has_fake, mean, read_jsonl, write_json


def score_rows(rows: list[dict[str, Any]]) -> dict[str, Any]:
    items, skipped = [], 0
    for index, row in enumerate(rows, 1):
        if not str(row.get("reference", "")).strip():
            skipped += 1  # WER is undefined for an empty reference
            continue
        items.append({"id": row.get("id", index), "wer": round(float(jiwer.wer(row["reference"], row.get("hypothesis", ""))), 4)})
    return {"metric": "WER", "n": len(items), "skippedEmptyReference": skipped, "containsFakeRows": has_fake(rows),
            "meanWer": mean([i["wer"] for i in items]), "items": items}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("input", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    write_json(score_rows(read_jsonl(args.input)), args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
