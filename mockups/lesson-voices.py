"""Records the audio lesson in js/lesson.js with two voices that come with Windows, one small file for each line.

    ..\\.venv\\Scripts\\python.exe lesson-voices.py            only lines that have no recording yet
    ..\\.venv\\Scripts\\python.exe lesson-voices.py --all      everything again

They stand in for the real voices, so no key and no internet are needed. Microsoft Heera and Microsoft Ravi (English, India) must be
installed: Windows Settings, Time & language, Speech. Needs ffmpeg on the PATH. Run voice-levels.py afterwards, for the wave.
"""
import json
import pathlib
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

VOICES = {"priya": ("Microsoft Heera", "-4%", "-8%"), "ravi": ("Microsoft Ravi", "+4%", "+14%")}  # voice, speed, pitch
SPEAK = r"""
param($list)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$wait = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$wait = $wait.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
foreach ($x in (Get-Content -Raw -Encoding UTF8 $list | ConvertFrom-Json)) {
  $v = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.DisplayName -eq $x.voice }
  if (-not $v) { throw "The voice $($x.voice) is not installed" }
  $s.Voice = $v
  $task = $wait.Invoke($null, @($s.SynthesizeSsmlToStreamAsync($x.ssml))); $task.Wait()
  $in = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.Result)
  $out = [System.IO.File]::Create($x.wav); $in.CopyTo($out); $out.Close(); $in.Close()
}
"""

here = pathlib.Path(__file__).resolve().parent
source = (here / "js" / "lesson.js").read_text("utf-8")
lesson, _ = json.JSONDecoder().raw_decode(source, source.index("{", source.index("window.LESSON =")))
lines = [x for p in lesson["parts"] for x in [*p["lines"], *p["again"], *([p["missing"]["line"]] if "missing" in p else [])]]
folder = here / "audio" / "lesson"
folder.mkdir(exist_ok=True)
todo = [x for x in lines if "--all" in sys.argv or not (folder / f"{x['id']}.en.opus").exists()]
with tempfile.TemporaryDirectory() as tmp:
    tmp = pathlib.Path(tmp)
    jobs = []
    for x in todo:
        voice, rate, pitch = VOICES[x["who"]]
        text = x["text"].replace("&", "&amp;").replace("<", "&lt;")
        jobs.append({"voice": voice, "wav": str(tmp / f"{x['id']}.wav"),
                     "ssml": f"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-IN'><prosody rate='{rate}' pitch='{pitch}'>{text}</prosody></speak>"})
    if jobs:
        (tmp / "list.json").write_text(json.dumps(jobs), "utf-8")
        (tmp / "speak.ps1").write_text(SPEAK, "utf-8")
        subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(tmp / "speak.ps1"), str(tmp / "list.json")], check=True)
    # The voices leave most of a second of silence at the end; a third is enough for a conversation.
    trim = "areverse,silenceremove=start_periods=1:start_silence=0.3:start_threshold=-50dB,areverse"
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda x: subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp / f"{x['id']}.wav"), "-af", trim, "-ac", "1", "-c:a", "libopus", "-b:a", "24k", str(folder / f"{x['id']}.en.opus")], check=True), todo))
print(len(todo), "lines recorded,", len(lines), "in the lesson")
