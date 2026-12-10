#!/usr/bin/env python3
"""Ask a running tutor-gateway the questions in tutor_questions.jsonl and score the answers.

    python scripts/tutor_eval.py tutor_questions.jsonl --class-code K7M2QX --chapter-id how-plants-make-food \
        --chapter-version 1 [--url http://localhost:8104] [--delay 3] [--out tutor.json]

Input JSONL rows: {question, expectGrounded, expectParagraphIds}.
Output: grounded accuracy, citation precision and recall, refusal correctness (out-of-chapter questions must be
grounded=false), and how many questions got an error instead of an answer.
Mind the gateway's rate limit (TUTOR_RATE_CLASS_PER_MIN): use --delay, or let the script wait on 429.
"""
from __future__ import annotations

import argparse
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx
from common import has_fake, mean, read_jsonl, write_json

MAX_TRIES = 4
Ask = Callable[[dict[str, Any]], dict[str, Any] | None]


def score(questions: list[dict[str, Any]], responses: list[dict[str, Any] | None]) -> dict[str, Any]:
    answered = [(q, r) for q, r in zip(questions, responses, strict=True) if r is not None]
    correct = [bool(r["grounded"]) == bool(q["expectGrounded"]) for q, r in answered]
    precision, recall = [], []
    for q, r in answered:
        expected = set(q.get("expectParagraphIds", []))
        if q["expectGrounded"] and r["grounded"] and expected:
            cited = set(r["paragraphIds"])
            precision.append(len(cited & expected) / len(cited) if cited else 0.0)
            recall.append(len(cited & expected) / len(expected))
    refusals = [r for q, r in answered if not q["expectGrounded"]]
    return {
        "n": len(questions), "nAnswered": len(answered), "nErrors": len(questions) - len(answered),
        "containsFakeRows": has_fake(questions),
        "groundedAccuracy": mean([float(c) for c in correct]),
        "citation": {"n": len(precision), "precision": mean(precision), "recall": mean(recall)},
        "refusal": {"n": len(refusals), "correctRate": mean([float(not r["grounded"]) for r in refusals])},
        "items": [{"index": i, "expectGrounded": q["expectGrounded"], "grounded": None if r is None else r["grounded"],
                   "paragraphIds": None if r is None else r["paragraphIds"]}
                  for i, (q, r) in enumerate(zip(questions, responses, strict=True), 1)],
    }


def make_asker(args: argparse.Namespace, client: httpx.Client) -> Ask:
    def ask(question: dict[str, Any]) -> dict[str, Any] | None:
        payload = {"classCode": args.class_code, "chapterId": args.chapter_id, "chapterVersion": args.chapter_version,
                   "question": question["question"], "mode": args.mode, "readingLevel": args.reading_level, "history": []}
        for _ in range(MAX_TRIES):
            response = client.post(f"{args.url}/v1/tutor/ask", json=payload)
            if response.status_code == 200:
                return response.json()
            if response.status_code != 429:
                return None
            time.sleep(min(int(response.headers.get("retry-after", "5")), 60))
        return None

    return ask


def run(questions: list[dict[str, Any]], ask: Ask, delay: float = 0.0,
        sleep: Callable[[float], None] = time.sleep) -> dict[str, Any]:
    responses = []
    for question in questions:
        responses.append(ask(question))
        sleep(delay)
    return score(questions, responses)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("questions", type=Path)
    parser.add_argument("--url", default="http://localhost:8104")
    parser.add_argument("--class-code", required=True)
    parser.add_argument("--chapter-id", required=True)
    parser.add_argument("--chapter-version", type=int, default=1)
    modes = ["new_to_this", "guided_hints", "exam_revision", "check_understanding"]
    parser.add_argument("--mode", default="new_to_this", choices=modes)
    parser.add_argument("--reading-level", default="simple", choices=["standard", "simple"])
    parser.add_argument("--delay", type=float, default=0.0, help="seconds to wait between questions")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    with httpx.Client(timeout=30.0) as client:
        write_json(run(read_jsonl(args.questions), make_asker(args, client), args.delay), args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
