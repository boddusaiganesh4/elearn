#!/usr/bin/env python3
"""Find out which Gemini models really answer for your API keys, and rank them for the app.

    .venv/Scripts/python scripts/gemini_models.py          # reads GEMINI_API_KEYS from .env

For every key: list the models, then send one small request to each, shaped like the app's own requests (JSON output
for text, a picture for page reading, audio for speech, 768 numbers for embeddings). Models that answer usefully are
written to data/gemini-models.json, newest first; the pipeline and tutor-gateway rotate through that list.
Costs one request per model per key (two or three where a model rejects the first shape). Keys are never written out.
"""
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

import httpx
import pymupdf
from google import genai
from google.genai import errors, types
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "gemini-models.json"
EMBED_MODEL = os.environ.get("GEMINI_MODEL_EMBED") or "gemini-embedding-2"
# These may answer, but they make pictures, music, transcripts or run agents: not a job this app has.
OTHER_JOB = re.compile(r"image|banana|lyria|omni|transcribe|computer-use|deep-research|antigravity|robotics|customtools|genie")
DEVANAGARI = re.compile(r"[ऀ-ॿ]")


class Reading(BaseModel):
    word: str
    hindi: str


def read_keys() -> list[str]:
    env = ROOT / ".env"
    if env.is_file():
        for line in env.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.strip().partition("=")
            if sep and not key.startswith("#"):
                os.environ.setdefault(key.strip(), value.strip())
    raw = os.environ.get("GEMINI_API_KEYS") or os.environ.get("GEMINI_API_KEY") or ""
    keys = [k.strip() for k in raw.split(",") if k.strip()]
    if not keys:
        sys.exit("Put GEMINI_API_KEYS=key1,key2 in .env first.")
    return keys


def picture_of(word: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page(width=200, height=80)
    page.insert_text((30, 52), word, fontsize=40)
    return page.get_pixmap(dpi=96).tobytes("png")


PICTURE = picture_of("leaf")


def thinks_by_level(model: str) -> bool:
    """Same rule as the app: only Gemini 3 and later (and the -latest aliases) accept thinking_level."""
    return bool(re.match(r"gemini-([3-9]|\d\d)\b", model) or (model.startswith("gemini-") and model.endswith("-latest")))


def ask_text(client, model: str, *, image: bool, thinking: bool) -> str:
    extra = {"thinking_config": types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW)} if thinking else {}
    parts = [types.Part.from_bytes(data=PICTURE, mime_type="image/png")] if image else []
    prompt = "Return the English word in the picture and its Hindi translation." if image else "Return the word 'leaf' and its Hindi translation."
    reply = client.models.generate_content(model=model, contents=[*parts, prompt], config=types.GenerateContentConfig(
        system_instruction="You translate school vocabulary. Return only JSON.", response_mime_type="application/json",
        response_schema=Reading, temperature=0.2, **extra))
    got = Reading.model_validate_json(reply.text or "")
    if not DEVANAGARI.search(got.hindi) or "leaf" not in got.word.lower():
        raise ValueError(f"wrong answer: {got.word!r} / {got.hindi!r}")
    return got.hindi


def probe_text(client, model: str) -> dict:
    """Try the full request first; if the model rejects its shape, drop the parts it does not support."""
    level = thinks_by_level(model)
    shapes = [(True, level), (False, level)] + ([(False, False)] if level else [])
    for n, (image, thinking) in enumerate(shapes):
        try:
            ask_text(client, model, image=image, thinking=thinking)
            return {"kind": "text", "vision": image}
        except errors.APIError as exc:
            if exc.code != 400 or n == len(shapes) - 1:
                raise
    raise AssertionError("unreachable")


def probe_tts(client, model: str) -> dict:
    reply = client.models.generate_content(model=model, contents="पत्ती हरी है।", config=types.GenerateContentConfig(
        response_modalities=["AUDIO"], speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Kore")))))
    if len(reply.candidates[0].content.parts[0].inline_data.data) < 1000:
        raise ValueError("no audio")
    return {"kind": "tts"}


def probe_embed(client, model: str) -> dict:
    reply = client.models.embed_content(model=model, contents=["title: none | text: chlorophyll"],
                                        config=types.EmbedContentConfig(output_dimensionality=768))
    if len(reply.embeddings[0].values) != 768:
        raise ValueError("not 768 numbers")
    return {"kind": "embed"}


def list_models(key: str) -> dict[str, list[str]]:
    """Every model the key can see. The SDK's list leaves many out (all the speech models), so ask the API itself."""
    found, page = {}, ""
    while True:
        reply = httpx.get("https://generativelanguage.googleapis.com/v1beta/models", timeout=60,
                          headers={"x-goog-api-key": key}, params={"pageSize": 1000, "pageToken": page})
        reply.raise_for_status()
        body = reply.json()
        found |= {m["name"].split("/")[-1]: m.get("supportedGenerationMethods", []) for m in body.get("models", [])}
        page = body.get("nextPageToken", "")
        if not page:
            return found


def outcome(client, model: str, actions: list[str]) -> dict:
    if "embedContent" in actions:
        probe = probe_embed
    elif "generateContent" in actions:
        probe = probe_tts if "tts" in model else probe_text
    else:
        return {"status": "not_probed", "detail": "needs a live connection the app does not use"}
    for attempt in (1, 2):
        began = time.monotonic()
        try:
            return {"status": "ok", **probe(client, model), "seconds": round(time.monotonic() - began, 1)}
        except errors.APIError as exc:
            message = str(exc)
            if exc.code == 429:
                if "limit: 0" in message:
                    return {"status": "no_free_quota"}
                wait = re.search(r"retry in (\d+(?:\.\d+)?)s", message)
                if attempt == 1 and "PerDay" not in message and wait and float(wait[1]) <= 60:
                    time.sleep(float(wait[1]) + 1)
                    continue
                return {"status": "rate_limited", "detail": message[:160]}
            if exc.code >= 500 and attempt == 1:
                time.sleep(3)
                continue
            return {"status": "error", "detail": f"{exc.code} {exc.message or ''}"[:160]}
        except Exception as exc:  # noqa: BLE001  a bad answer or a timeout: the model is not useful for us
            return {"status": "error", "detail": f"{type(exc).__name__}: {exc}"[:160]}
    return {"status": "error", "detail": "no answer"}


def probe_key(number: int, key: str) -> dict[str, dict]:
    client = genai.Client(api_key=key, http_options=types.HttpOptions(api_version="v1beta", timeout=60_000))
    try:
        listed = list_models(key)
    except httpx.HTTPError as exc:
        status = getattr(getattr(exc, "response", None), "status_code", type(exc).__name__)
        print(f"key {number}: cannot list models ({status}). Check this key.", flush=True)
        return {}
    print(f"key {number}: {len(listed)} models listed", flush=True)
    results = {}
    for model, actions in listed.items():
        results[model] = outcome(client, model, actions)
        print(f"  key {number}  {results[model]['status']:<14} {model}", flush=True)
    return results


def rank(model: str, prefer: tuple[str, ...]) -> tuple:
    """Newest first: Gemini before Gemma, higher version, stable before preview, then the variant this job prefers."""
    version = re.match(r"(?:gemini|gemma)-(\d+(?:\.\d+)?)", model)
    variant = "lite" if "flash-lite" in model else "flash" if "flash" in model else "pro" if "-pro" in model else "other"
    return (model.endswith("-latest"), not model.startswith("gemini"), -float(version[1]) if version else 0.0,
            "preview" in model, prefer.index(variant), model)


def quick_first(model: str) -> tuple:
    """Flash-Lite answers in about a second, so those come first (newest first), then everything else, newest first."""
    return ("flash-lite" not in model or model.endswith("-latest"), rank(model, ("lite", "flash", "other", "pro")))


def main() -> None:
    keys = read_keys()
    with ThreadPoolExecutor(len(keys)) as pool:
        per_key = list(pool.map(probe_key, range(1, len(keys) + 1), keys))

    answered: dict[str, dict] = {}
    for results in per_key:
        for model, r in results.items():
            if r["status"] == "ok":
                best = answered.setdefault(model, dict(r, keys=0))
                best["keys"] += 1
                best["vision"] = best.get("vision") or r.get("vision", False)
    text = [m for m, r in answered.items() if r["kind"] == "text" and not OTHER_JOB.search(m)]
    lite_first, strong_first = ("lite", "flash", "other", "pro"), ("pro", "flash", "other", "lite")
    roles = {
        "bulk": sorted(text, key=lambda m: rank(m, lite_first)),
        "tutor": sorted(text, key=quick_first),  # a student is waiting: the newest models can take 10 to 30 s
        "hard": sorted((m for m in text if answered[m]["vision"]), key=lambda m: rank(m, strong_first)),
        "tts": sorted((m for m, r in answered.items() if r["kind"] == "tts"), key=lambda m: rank(m, strong_first)),
    }
    if not any(roles.values()):
        sys.exit(f"No model answered. {OUT.name} was not changed (daily limits may be used up: try again tomorrow).")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "checkedAt": datetime.now(UTC).isoformat(timespec="seconds"), "roles": roles,
        "embed": EMBED_MODEL if EMBED_MODEL in answered else None,
        "results": {m: {f"key{n}": res.get(m) for n, res in enumerate(per_key, 1)} for m in sorted({m for r in per_key for m in r})},
    }, indent=1), encoding="utf-8")

    print()
    for role, models in roles.items():
        print(f"{role:<6}{len(models):>3}: {', '.join(models) or 'none'}")
    print(f"embed    : {EMBED_MODEL if EMBED_MODEL in answered else f'{EMBED_MODEL} did NOT answer'}")
    print(f"Saved {OUT.relative_to(ROOT)}. Restart the services to use it.")


if __name__ == "__main__":
    main()
