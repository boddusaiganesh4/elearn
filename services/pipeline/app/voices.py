"""Offline voices (Piper) for the lesson in Indian languages: no key, no internet and no cost.

The models are not in the repository. They are read from VOICES_DIR (default data/voices), downloaded from
https://huggingface.co/rhasspy/piper-voices. A Gemini key makes recordings with Gemini's voices instead.
"""
import io
import os
import wave
from functools import cache
from pathlib import Path

# language -> speaker -> (model, speaker id of a model with many voices)
VOICES = {
    "hi": {"teacher": ("hi_IN-priyamvada-medium", None), "student": ("hi_IN-rohan-medium", None)},
    "te": {"teacher": ("te_IN-padmavathi-medium", None), "student": ("te_IN-venkatesh-medium", None)},
    "kn": {"teacher": ("kn_IN-google-medium", "knf_09696"), "student": ("kn_IN-google-medium", "knm_02894")},
}


def folder() -> Path:
    return Path(os.environ.get("VOICES_DIR") or Path(__file__).resolve().parents[3] / "data" / "voices")


def has(language: str) -> bool:
    return language in VOICES and all((folder() / f"{model}.onnx").is_file() for model, _ in VOICES[language].values())


def voice_key(language: str) -> str:
    """What makes two recordings of the same words differ."""
    return "piper|" + "|".join(f"{model}:{who or ''}" for model, who in VOICES[language].values())


def model_names(language: str) -> list[str]:
    return sorted({f"piper-{model}" for model, _ in VOICES[language].values()})


@cache
def _load(path: str):
    from piper_tts import PiperVoice  # only needed where offline recordings are made
    return PiperVoice.load(path)


def speak(text: str, language: str, speaker: str) -> bytes:
    from piper_tts import SynthesisConfig
    model, name = VOICES[language][speaker]
    voice = _load(str(folder() / f"{model}.onnx"))
    speaker_id = voice.config.speaker_id_map.get(name) if name else None
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        voice.synthesize_wav(text, w, syn_config=SynthesisConfig(speaker_id=speaker_id))
    return out.getvalue()
