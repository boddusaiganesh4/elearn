"""Measures how loud each English recording is, 20 times a second, for the wave in the voice player.

    ..\\.venv\\Scripts\\python.exe voice-levels.py

A page opened by double-click may not analyse its own audio, so js/voice-levels.js holds the answer ready made:
one letter for each twentieth of a second, a (silent) to z (loudest). Needs ffmpeg on the PATH.
"""
import array
import json
import pathlib
import subprocess
from concurrent.futures import ThreadPoolExecutor

RATE, STEP = 8000, 400
here = pathlib.Path(__file__).parent
out = {}
files = sorted((here / "audio").rglob("*.en.opus"))
sound = lambda f: subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-f", "s16le", "-ac", "1", "-ar", str(RATE), "-"], capture_output=True, check=True).stdout
with ThreadPoolExecutor(4) as pool:
    sounds = list(pool.map(sound, files))
for f, raw in zip(files, sounds):
    pcm = array.array("h", raw[: len(raw) // 2 * 2])
    rms = [(sum(x * x for x in pcm[i : i + STEP]) / STEP) ** 0.5 for i in range(0, len(pcm), STEP)]
    top = max(rms) or 1
    out[f.relative_to(here / "audio").as_posix().removesuffix(".en.opus")] = "".join(chr(97 + round(25 * (r / top) ** 0.7)) for r in rms)
(here / "js" / "voice-levels.js").write_text("// Made by voice-levels.py.\nwindow.VOICE_LEVELS = " + json.dumps(out, separators=(",", ":")) + ";\n", encoding="utf-8")
print(len(out), "recordings,", sum(map(len, out.values())) / 20, "seconds")
