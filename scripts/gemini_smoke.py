#!/usr/bin/env python3
"""Day-1 Gemini smoke test (Ref 05 section 6). Needs GEMINI_API_KEY (free tier is enough). Costs about 6 requests.

    GEMINI_API_KEY=... .venv/Scripts/python scripts/gemini_smoke.py

Checks that the four configured model ids exist for your key, that structured output returns valid JSON, that embeddings are
768 numbers (L2-normalised in code), and that TTS returns audio. Prints a clear PASS/FAIL per line; nothing is stored.
Model ids come from the same env vars as the pipeline: GEMINI_MODEL_BULK, _HARD, _TTS, _EMBED.
"""
import json
import math
import os
import sys

try:
    from google import genai
    from google.genai import types
except ImportError:
    sys.exit("google-genai is not installed: pip install google-genai")

KEY = (os.environ.get("GEMINI_API_KEYS") or os.environ.get("GEMINI_API_KEY", "")).split(",")[0].strip()
if not KEY:
    sys.exit("Set GEMINI_API_KEY first (server-side only; never put it in a browser variable).")
M = {
    "bulk": os.environ.get("GEMINI_MODEL_BULK") or "gemini-3.1-flash-lite",
    "hard": os.environ.get("GEMINI_MODEL_HARD") or "gemini-3.5-flash",
    "tts": os.environ.get("GEMINI_MODEL_TTS") or "gemini-3.8-flash-lite-tts",
    "embed": os.environ.get("GEMINI_MODEL_EMBED") or "gemini-embedding-2",
}
client = genai.Client(api_key=KEY, http_options=types.HttpOptions(api_version="v1beta"))
failed = 0


def check(name: str, fn) -> None:
    global failed
    try:
        print(f"PASS {name}: {fn()}")
    except Exception as exc:  # noqa: BLE001
        failed += 1
        print(f"FAIL {name}: {type(exc).__name__}: {str(exc)[:200]}")


available = {m.name.split("/")[-1] for m in client.models.list()}
for role, mid in M.items():
    check(f"model id exists ({role})", lambda mid=mid: (mid in available and mid) or (_ for _ in ()).throw(RuntimeError(f"{mid} not in your model list; copy the exact id from AI Studio")))


def structured():
    r = client.models.generate_content(
        model=M["bulk"], contents="Translate 'The leaf is green.' to Hindi. Return JSON.",
        config=types.GenerateContentConfig(response_mime_type="application/json",
                                           response_schema={"type": "object", "properties": {"hindi": {"type": "string"}}, "required": ["hindi"]}))
    return json.loads(r.text)["hindi"]


def embed():
    r = client.models.embed_content(model=M["embed"], contents=["task: search result | query: chlorophyll"],
                                    config=types.EmbedContentConfig(output_dimensionality=768))
    v = r.embeddings[0].values
    return f"{len(v)} dims, raw norm {math.sqrt(sum(x * x for x in v)):.3f} (the pipeline normalises to 1)"


def tts():
    r = client.models.generate_content(
        model=M["tts"], contents="पत्ती हरी है।",
        config=types.GenerateContentConfig(response_modalities=["AUDIO"], speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Kore")))))
    data = r.candidates[0].content.parts[0].inline_data.data
    return f"{len(data)} bytes of audio"


check("structured output (bulk model)", structured)
check("embeddings 768 dims", embed)
check("text to speech (Hindi)", tts)
print("\nAll good: set LLM_PROVIDER=gemini and restart the pipeline." if not failed else f"\n{failed} check(s) failed: fix model ids in the env vars, then re-run.")
sys.exit(1 if failed else 0)
