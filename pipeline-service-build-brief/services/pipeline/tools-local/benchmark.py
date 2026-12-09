#!/usr/bin/env python3
"""Time each local model on one small chapter and print a table. Prints "not installed" for missing models.

Usage (from services/pipeline):  LLM_PROVIDER=local python tools-local/benchmark.py [--language hi]
Nothing is downloaded and no speed is assumed: a row shows only what was measured on this machine.
"""
import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import Settings  # noqa: E402
from app.llm.adapter import UpstreamUnavailable  # noqa: E402
from app.llm.local import LocalProvider  # noqa: E402
from app.llm.schemas import TranslateOut  # noqa: E402

SENTENCES = ["Plants make their own food using sunlight, water and carbon dioxide.", "This process is called photosynthesis."]


def timed(label: str, fn, rows: list[tuple[str, str]]) -> None:
    started = time.perf_counter()
    try:
        fn()
        rows.append((label, f"{time.perf_counter() - started:.2f} s"))
    except UpstreamUnavailable as exc:
        rows.append((label, str(exc) if "not installed" in str(exc) else f"not installed ({exc})"))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--language", default="hi")
    args = parser.parse_args()
    provider = LocalProvider(Settings.from_env())
    rows: list[tuple[str, str]] = []
    prompt = "DATA: " + json.dumps({"sentences": [{"id": "p001.s01", "source": SENTENCES[0]}]})
    timed("translate + simplify (llama.cpp GGUF)", lambda: provider.generate_json(
        task="translate", tier="bulk", system="Translate to " + args.language, prompt=prompt, schema=TranslateOut), rows)
    timed("tts (MMS-TTS)", lambda: provider.tts(SENTENCES[0], language=args.language), rows)
    timed("embed (sentence-transformers)", lambda: provider.embed(SENTENCES, kind="document"), rows)
    print(f"{'task':45} result")
    for label, result in rows:
        print(f"{label:45} {result}")
    print("\ncapability status:")
    for name, status in provider.status().items():
        print(f"  {name:10} {status}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
