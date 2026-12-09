#!/usr/bin/env python3
"""chrF++ of the system translation and of the baseline, each against the teacher reference.

    python scripts/chrf.py translation_refs.jsonl [--out chrf.json]

Input JSONL rows: {sentenceId, reference, system, baseline}. Output: per-sentence scores, means and n.
"""
from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

from common import has_fake, mean, read_jsonl, write_json
from sacrebleu.metrics import CHRF

METRIC = CHRF(word_order=2)  # word_order=2 is chrF++


def score_rows(rows: list[dict[str, Any]]) -> dict[str, Any]:
    system: dict[str, float] = {}
    baseline: dict[str, float] = {}
    for row in rows:
        key = str(row["sentenceId"])
        system[key] = round(METRIC.sentence_score(row["system"], [row["reference"]]).score, 2)
        baseline[key] = round(METRIC.sentence_score(row["baseline"], [row["reference"]]).score, 2)
    system_mean, baseline_mean = mean(list(system.values())), mean(list(baseline.values()))
    delta = None if system_mean is None or baseline_mean is None else round(system_mean - baseline_mean, 2)
    return {"metric": "chrF++", "n": len(rows), "containsFakeRows": has_fake(rows),
            "system": {"mean": system_mean, "perSentence": system},
            "baseline": {"mean": baseline_mean, "perSentence": baseline}, "meanDelta": delta}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("input", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    write_json(score_rows(read_jsonl(args.input)), args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
