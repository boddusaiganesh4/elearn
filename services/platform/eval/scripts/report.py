#!/usr/bin/env python3
"""Build one Markdown report from the evaluation outputs and the two CSV files.

    python scripts/report.py [--chrf chrf.json] [--wer wer.json] [--tutor tutor.json] \
        [--comprehension comprehension.csv] [--a11y a11y_tasks.csv] --out report.md

comprehension.csv columns: learnerId, group, pre, post, retention. a11y_tasks.csv columns: task, tool, completed, seconds.
Every table shows n, and any n below 30 gets the line "small sample; interpret with caution". No result is invented:
a section appears only when its input file was given.
"""
from __future__ import annotations

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pandas as pd
from common import SMALL_SAMPLE, SMALL_SAMPLE_NOTE

TRUE_VALUES = {"1", "true", "yes", "y", "done", "completed"}


def fmt(value: Any, digits: int = 2) -> str:
    return "n/a" if value is None or (isinstance(value, float) and pd.isna(value)) else f"{value:.{digits}f}"


def table(header: list[str], rows: list[list[str]]) -> str:
    lines = ["| " + " | ".join(header) + " |", "|" + "|".join("---" for _ in header) + "|"]
    return "\n".join(lines + ["| " + " | ".join(r) + " |" for r in rows])


def caution(n: int) -> str:
    return f"\n_n = {n}. {SMALL_SAMPLE_NOTE}._\n" if n < SMALL_SAMPLE else f"\n_n = {n}._\n"


def fake_banner(is_fake: bool) -> str:
    return "\n> **Contains FAKE example rows. These are not real results.**\n" if is_fake else ""


def chrf_section(data: dict[str, Any]) -> str:
    rows = [["system", fmt(data["system"]["mean"])], ["baseline", fmt(data["baseline"]["mean"])],
            ["difference (system - baseline)", fmt(data["meanDelta"])]]
    return ("## Translation quality (chrF++ against the teacher reference)\n" + fake_banner(data["containsFakeRows"])
            + "\n" + table(["text", "mean chrF++"], rows) + caution(data["n"]))


def wer_section(data: dict[str, Any]) -> str:
    return ("## Spoken questions (word error rate, lower is better)\n" + fake_banner(data["containsFakeRows"])
            + "\n" + table(["items", "mean WER"], [[str(data["n"]), fmt(data["meanWer"], 3)]]) + caution(data["n"]))


def tutor_section(data: dict[str, Any]) -> str:
    rows = [["grounded accuracy", fmt(data["groundedAccuracy"], 3), str(data["nAnswered"])],
            ["citation precision", fmt(data["citation"]["precision"], 3), str(data["citation"]["n"])],
            ["citation recall", fmt(data["citation"]["recall"], 3), str(data["citation"]["n"])],
            ["refusal correctness (out-of-chapter)", fmt(data["refusal"]["correctRate"], 3), str(data["refusal"]["n"])]]
    errors = f"\nQuestions that got an error instead of an answer: {data['nErrors']}.\n" if data["nErrors"] else ""
    return ("## Tutor (grounding and citations)\n" + fake_banner(data["containsFakeRows"]) + "\n"
            + table(["measure", "value", "n"], rows) + errors + caution(data["n"]))


def comprehension_section(frame: pd.DataFrame) -> str:
    for column in ("pre", "post", "retention"):
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    frame["gain"] = frame["post"] - frame["pre"]
    rows = []
    for group, part in [*frame.groupby("group"), ("all learners", frame)]:
        rows.append([str(group), str(len(part)), fmt(part["pre"].mean()), fmt(part["post"].mean()),
                     fmt(part["gain"].mean()), fmt(part["retention"].mean())])
    fake = "note" in frame and frame["note"].astype(str).str.contains("fake", case=False).any()
    return ("## Comprehension (pre, post and one-week retention scores)\n" + fake_banner(bool(fake)) + "\n"
            + table(["group", "n", "mean pre", "mean post", "mean gain", "mean retention"], rows) + caution(len(frame)))


def a11y_section(frame: pd.DataFrame) -> str:
    frame["done"] = frame["completed"].astype(str).str.strip().str.lower().isin(TRUE_VALUES)
    frame["seconds"] = pd.to_numeric(frame["seconds"], errors="coerce")
    rows = [[str(tool), str(len(part)), f"{part['done'].sum()} of {len(part)}", fmt(part["seconds"].median(), 0)]
            for tool, part in frame.groupby("tool")]
    fake = "note" in frame and frame["note"].astype(str).str.contains("fake", case=False).any()
    return ("## Screen-reader tasks\n" + fake_banner(bool(fake)) + "\n"
            + table(["tool", "tasks", "completed", "median seconds"], rows) + caution(len(frame)))


def build_report(args: argparse.Namespace) -> str:
    parts = [f"# Evaluation report\n\nGenerated {datetime.now(UTC).strftime('%Y-%m-%dT%H:%M:%SZ')}."]
    for path, section in ((args.chrf, chrf_section), (args.wer, wer_section), (args.tutor, tutor_section)):
        if path:
            parts.append(section(json.loads(path.read_text(encoding="utf-8"))))
    if args.comprehension:
        parts.append(comprehension_section(pd.read_csv(args.comprehension)))
    if args.a11y:
        parts.append(a11y_section(pd.read_csv(args.a11y)))
    if len(parts) == 1:
        parts.append("No input files were given, so there is nothing to report.")
    return "\n\n".join(parts) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ("chrf", "wer", "tutor", "comprehension", "a11y"):
        parser.add_argument(f"--{name}", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    args.out.write_text(build_report(args), encoding="utf-8")
    print(f"wrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
