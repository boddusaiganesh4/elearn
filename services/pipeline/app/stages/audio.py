"""Stage audio: one Opus file per sentence per level (ffmpeg, 24 kbps mono), durations measured, checkpointed."""
import os
import re
import shutil
import subprocess
import tempfile
from collections.abc import Callable
from pathlib import Path

from app.jobs.context import JobFailure
from app.jobs.store import read_json, write_json
from app.llm.adapter import LlmProvider
from app.util.numbers import strip_markers


def _tool(name: str) -> str | None:
    found = shutil.which(name)
    if found or name != "ffmpeg":
        return found
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return None


def measure_ms(path: Path) -> int:
    """Duration in ms via ffprobe, or by reading `ffmpeg -i` output when ffprobe is not installed."""
    probe = _tool("ffprobe")
    if probe:
        out = subprocess.run([probe, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
                             capture_output=True, text=True, timeout=60)
        if out.returncode == 0 and out.stdout.strip():
            return max(1, round(float(out.stdout.strip()) * 1000))
    ffmpeg = _tool("ffmpeg")
    info = subprocess.run([ffmpeg, "-hide_banner", "-i", str(path)], capture_output=True, text=True, timeout=60).stderr
    m = re.search(r"Duration: (\d+):(\d+):(\d+(?:\.\d+)?)", info)
    if not m:
        raise JobFailure("internal_error", "could not measure audio duration")
    return max(1, round((int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])) * 1000))


def wav_to_opus(wav: bytes, out: Path) -> int:
    ffmpeg = _tool("ffmpeg")
    if not ffmpeg:
        raise JobFailure("internal_error", "ffmpeg is not installed or not on PATH")
    out.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_wav = tempfile.mkstemp(suffix=".wav")
    tmp_out = out.with_name(f".tmp-{out.name}")
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(wav)
        run = subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", tmp_wav, "-c:a", "libopus", "-b:a", "24k", "-ac", "1",
                              "-f", "opus", str(tmp_out)], capture_output=True, text=True, timeout=120)
        if run.returncode != 0:
            raise JobFailure("internal_error", f"ffmpeg failed: {run.stderr.strip()[:300]}")
        os.replace(tmp_out, out)
    finally:
        Path(tmp_wav).unlink(missing_ok=True)
        tmp_out.unlink(missing_ok=True)
    return measure_ms(out)


def sentence_tracks(draft: dict, levels: list[str], durations: dict[str, int]) -> list[dict]:
    """audio.json tracks in reading order (standard before simple), only for files that exist."""
    tracks = []
    for p in draft["content"]["paragraphs"]:
        for s in p["sentences"]:
            for level in ("standard", "simple"):
                rel = f"audio/{s['id']}.{level}.opus"
                if level in levels and rel in durations:
                    tracks.append({"sentenceId": s["id"], "level": level, "file": rel, "durationMs": durations[rel]})
    return tracks


def run_audio(provider: LlmProvider, draft: dict, levels: list[str], pack_dir: Path, work_dir: Path,
              tick: Callable[[float], None]) -> None:
    """Generate missing files, checkpointing after every sentence so a quota pause resumes where it stopped."""
    language = draft["content"]["targetLanguage"]
    checkpoint = work_dir / "stage-audio.json"
    durations: dict[str, int] = (read_json(checkpoint) or {}).get("durations", {})
    jobs = [(s["id"], level, strip_markers(s[level]).strip()) for level in levels
            for p in draft["content"]["paragraphs"] for s in p["sentences"]]
    jobs = [j for j in jobs if j[2]]
    for n, (sid, level, text) in enumerate(jobs, start=1):
        rel = f"audio/{sid}.{level}.opus"
        if rel in durations and (pack_dir / rel).is_file():
            tick(n / len(jobs))
            continue
        durations[rel] = wav_to_opus(provider.tts(text, language=language), pack_dir / rel)
        write_json(checkpoint, {"durations": durations})
        tick(n / len(jobs))
    doc = {"schemaVersion": "1.0", "chapterId": draft["chapterId"], "language": language, "codec": "opus",
           "tracks": sentence_tracks(draft, levels, durations)}
    write_json(pack_dir / "audio.json", doc)
