"""A quick check of a new recording: is there a voice in it, and is it about as long as its words?"""
import array
import io
import sys
import wave

QUIET = 200  # of 32767
SHORTEST, LONGEST = 0.12, 1.5  # seconds for one word
SPARE = 3.0  # seconds: short lines have a little silence around them


def recording_problem(wav: bytes, words: int) -> str | None:
    try:
        with wave.open(io.BytesIO(wav)) as w:
            seconds, width, raw = w.getnframes() / w.getframerate(), w.getsampwidth(), w.readframes(w.getnframes())
    except (wave.Error, EOFError) as exc:
        return f"not a sound file ({exc})"
    if width == 2:
        samples = array.array("h", raw)
        if sys.byteorder == "big":
            samples.byteswap()
        if not samples or max(max(samples), -min(samples)) < QUIET:
            return "it is silent"
    if seconds < words * SHORTEST:
        return "it is cut off"
    if seconds > words * LONGEST + SPARE:
        return "it is much longer than its words"
    return None
