"""The audio lesson (VOICE-LEARNING-PLAN.md): Priya Menon and Ravi talk the chapter through, in English, topic by topic.

It is written from the English of the chapter, one step at a time: first the plan (the parts, all
empty), then one part per call. Everything is checked in code (plan 7.1): a part that breaks a rule is written once more, and
what is still wrong is marked for the teacher on the line it belongs to. A new draft comes with the whole lesson written
(write_whole_lesson), for the teacher to check; made again from the editor, it needs the English checked first. The studio keeps
the result in draft.lesson. The build
job records an approved lesson, one clip for each line, and the pack carries it as media/lesson.json.
"""
import copy
import hashlib
import re
import shutil
from collections.abc import Callable
from pathlib import Path

from app import voices
from app.config import LESSON_SPEAKERS
from app.jobs.context import JobFailure
from app.jobs.store import read_json, write_json
from app.llm import prompts
from app.llm.adapter import InvalidOutput, LlmProvider, QuotaExhausted, UpstreamUnavailable
from app.llm.schemas import LessonCheckOut, LessonLineOut, LessonPartOut, LessonPlanOut
from app.stages.audio import wav_to_opus
from app.stages.english import publishable as english_checked
from app.util.nfc import nfc
from app.util.numbers import strip_markers
from app.util.sound import recording_problem
from app.util.spoken import spoken_numbers

LESSON_FILE = "media/lesson.json"
KINDS = ("signpost", "explain", "example", "wrong_idea", "correction", "question", "answer", "picture", "recap", "bridge")
STATES_FACTS = {"explain", "answer", "correction", "picture"}
PAUSE_MS = 4000
MAX_TOPICS = 8
MAX_LINES = 60
MAX_TEXT = 600
LONG_SENTENCE = 25  # words; the writer is asked for 15
LONG_TURN = 5  # sentences; the writer is asked for 3
LONG_PART = 1100  # words, about 8 minutes
FOR_EYES = re.compile(r"\b(?:as you (?:can )?see|you can see (?:here|in|on)|look at (?:this|the|that) (?:picture|figure|diagram|image|page|table)|look here"
                      r"|(?:picture|figure|diagram|image|table) (?:above|below)|(?:shown|given|seen) (?:above|below|here))\b", re.I)
SYMBOLS = re.compile(r"[=^_\\{}<>|~+*/#→⇌×÷√²³°%&]")
INTRO, CLOSING = "What you will learn", "Doubts, recap and quiz"

SHAPES = {
    "intro": "The opening. In this order: {teacher} says the chapter's title (signpost). {teacher} says hello and names both speakers. "
             "{student} tells the puzzle in DATA.hook and {teacher} gives a short answer that makes the listener curious. {teacher} says in plain "
             "words what the listener will learn: first how many things, then one for each of DATA.topics (signpost). {student} asks what to do when "
             "stuck, and {teacher} says: say, I did not understand, and I will explain it another way. {teacher} says how many topics there are and "
             "starts. 6 to 9 lines. \"again\" is [].",
    "topic": "Topic {number} of {count}: \"{title}\". In this order: (1) signpost: \"Topic {number} of {count}. {title}.\" (2) a question that "
             "makes the listener curious. (3) {teacher} explains one idea at a time, two or three short sentences, and {student} reacts. (4) the "
             "real-life example, see DATA.example. (5) {student} says the wrong idea in DATA.wrongIdea (kind wrong_idea). They test it together and "
             "{teacher} puts it right (kind correction). (6) a check question to the listener with pause true, then the answer AND the reason. "
             "(7) recap: {student} says the idea back in one sentence. (8) bridge: one line that leads to {next}. 10 to 30 lines. "
             "\"again\" is the same idea told once more for a listener who did not understand: 3 to 5 lines, simpler words and a DIFFERENT example.",
    "closing": "The ending. In this order: {student} asks 2 or 3 doubts that students often have, and {teacher} clears each one (use DATA.mistakes when "
               "it is not empty). {teacher} asks {student} to tell the chapter in their own words, and {student} says the main ideas (recap). "
               "{teacher} asks 3 to 5 quick check questions, each with pause true, and after each one gives the answer and the reason. One kind line to "
               "end (bridge). 12 to 25 lines. \"again\" is [].",
}


class NotReady(Exception):
    """The lesson cannot be made from this draft yet; the message says why in words a teacher can use."""


# ---------------------------------------------------------------- the English of the chapter

def _t(text: str | None) -> str:
    return nfc(" ".join(strip_markers(text or "").split()))


def _cut(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def ready(draft: dict) -> bool:
    """The chapter is in English, or the teacher has checked its English."""
    return draft["content"]["targetLanguage"] == "en" or english_checked(draft)


def english_paragraphs(draft: dict) -> list[dict]:
    """The chapter as it can be said: equations in words, pictures as their description."""
    content, english = draft["content"], draft.get("english") or {}
    spoken = {e["id"]: e["spoken"] for e in content.get("equations", [])} | {e["id"]: e["spoken"] for e in english.get("equations", [])}
    pictures = {f["id"]: f["longDescription"] for f in content.get("figures", [])} | {
        f["id"]: f["longDescription"] for f in english.get("figures", [])}
    out = []
    for p in content["paragraphs"]:
        if p["kind"] == "equation" and p.get("equationId") in spoken:
            text = "Equation, said in words: " + ". ".join(_t(s) for s in spoken[p["equationId"]])
        else:
            text = " ".join(_t(s["source"]) for s in p["sentences"])
        if p["kind"] == "figure" and pictures.get(p.get("figureId")):
            text = f"Picture. {text} What it shows: {_t(pictures[p['figureId']])}"
        if text.strip():
            out.append({"id": p["id"], "kind": p["kind"], "text": text.strip()})
    return out


def _words(draft: dict, ids: set[str]) -> list[dict]:
    """The glossary words of these paragraphs with their English meaning."""
    meaning = {g["id"]: g["definition"] for g in (draft.get("english") or {}).get("glossary", [])}
    if draft["content"]["targetLanguage"] == "en":
        meaning = {t["id"]: t["definition"] for t in draft["glossary"]["terms"]} | meaning
    return [{"word": t["en"], "meaning": _t(meaning.get(t["id"], "")), "paragraphIds": [p for p in t["paragraphIds"] if p in ids]}
            for t in draft["glossary"]["terms"] if ids & set(t["paragraphIds"])]


# ---------------------------------------------------------------- step 1: the plan

def _topic(number: int, kind: str, title: str, ids: list[str], **extra) -> dict:
    return {"id": f"t{number:02d}", "kind": kind, "title": _cut(title, 80), "paragraphIds": ids, **extra, "lines": [], "again": []}


def plan_lesson(provider: LlmProvider, draft: dict, checked_only: bool = True) -> dict:
    """A new lesson: its parts with what each must teach, and no lines yet."""
    if checked_only and not ready(draft):
        raise NotReady("Check the English first. The audio lesson is written from the English of the chapter.")
    paragraphs = english_paragraphs(draft)
    teaching = [p["id"] for p in paragraphs if p["kind"] != "heading"]
    if not teaching:
        raise NotReady("This chapter has no text to make a lesson from.")
    order = {p["id"]: n for n, p in enumerate(paragraphs)}

    def usable(out: LessonPlanOut) -> None:
        if not 1 <= len(out.topics) <= MAX_TOPICS:
            raise ValueError(f"make 2 to {MAX_TOPICS} topics")
        for t in out.topics:
            if not _t(t.title) or not [i for i in t.paragraphIds if i in order] or not [i for i in t.ideas if _t(i)]:
                raise ValueError("every topic needs a title, at least one idea and paragraph ids from the chapter")

    data = {"title": _t(draft["content"]["title"]["source"])}
    system, prompt = prompts.render("lesson_plan", "en", data, chapter=prompts.chapter_block(paragraphs), **LESSON_SPEAKERS)
    out = provider.generate_json(task="lesson_plan", tier="hard", system=system, prompt=prompt, schema=LessonPlanOut, check=usable)

    groups = [[i for i in dict.fromkeys(t.paragraphIds) if i in order] for t in out.topics]
    # Nothing of the chapter may be lost: a paragraph the plan forgot joins the topic of the text before it.
    for pid in teaching:
        if not any(pid in g for g in groups):
            before = [n for n, g in enumerate(groups) if any(order[i] < order[pid] for i in g)]
            groups[before[-1] if before else 0].append(pid)
    topics = [_topic(0, "intro", INTRO, [], ideas=[_cut(_t(t.title), 300) for t in out.topics][:12],
                     **({"example": _cut(_t(out.hook), 300)} if _t(out.hook) else {}))]
    for n, (t, ids) in enumerate(zip(out.topics, groups, strict=True), start=1):
        extra = {"ideas": [_cut(_t(i), 300) for i in t.ideas if _t(i)][:12]}
        extra |= {key: _cut(_t(value), 300) for key, value in (("wrongIdea", t.wrongIdea), ("example", t.example)) if _t(value)}
        topics.append(_topic(n, "topic", _t(t.title), sorted(ids, key=order.__getitem__), **extra))
    topics.append(_topic(len(topics), "closing", CLOSING, []))
    return {"speakers": dict(LESSON_SPEAKERS), "topics": topics}


# ---------------------------------------------------------------- step 2: one part

def _sentences(text: str) -> list[str]:
    return [s for s in re.split(r"(?<=[.?!])\s+", text) if s]


def _line_style(text: str) -> str | None:
    """Why a line does not work for the ear, or None."""
    if FOR_EYES.search(text):
        return "It asks the listener to look at something."
    if SYMBOLS.search(text):
        return "It has a symbol that cannot be said. Write it in words."
    if any(len(s.split()) > LONG_SENTENCE for s in _sentences(text)):
        return "A sentence is long. Short sentences are easier to follow by ear."
    if len(_sentences(text)) > LONG_TURN:
        return "One person speaks for a long time here."
    return None


def _clean(items: list[LessonLineOut], valid: set[str]) -> list[dict]:
    out = []
    for item in items[:MAX_LINES]:
        text = _t(item.text)
        if not text or len(text) > MAX_TEXT or item.speaker not in ("teacher", "student") or item.kind not in KINDS:
            continue
        cites = [i for i in dict.fromkeys(item.paragraphIds) if i in valid][:20]
        out.append({"speaker": item.speaker, "kind": item.kind, "text": text, "paragraphIds": cites,
                    "pause": item.pause and item.kind == "question", "outside": _t(item.outside)})
    return out


def _uncorrected(lines: list[dict]) -> list[int]:
    """Wrong ideas that nobody puts right before the part ends."""
    return [n for n, ln in enumerate(lines) if ln["kind"] == "wrong_idea"
            and not any(later["speaker"] == "teacher" and later["kind"] in ("correction", "answer", "explain") for later in lines[n + 1:])]


def _part_problems(kind: str, lines: list[dict], again: list[dict]) -> list[str]:
    """What is wrong with the part as a whole; the writer gets this list once (plan 7.1)."""
    kinds = {ln["kind"] for ln in lines}
    problems = []
    if len(lines) < 3:
        problems.append("it has too few usable lines")
    if len({ln["speaker"] for ln in lines}) < 2:
        problems.append("only one person speaks")
    if kind == "topic":
        problems += [f"it has no {name}" for name, there in (
            ("real-life example (kind example)", "example" in kinds or any(ln["outside"] for ln in lines)),
            ("wrong idea that gets corrected (kinds wrong_idea and correction)", "wrong_idea" in kinds)) if not there]
        if not again:
            problems.append('"again" is empty')
    if kind != "intro" and not any(ln["pause"] for ln in lines):
        problems.append("no question has pause true")
    if any(ln["pause"] and n + 1 == len(lines) for n, ln in enumerate(lines)):
        problems.append("the last line is a question with a pause, and nobody answers it")
    if _uncorrected(lines):
        problems.append("a wrong idea is never corrected")
    if sum(len(ln["text"].split()) for ln in lines) > LONG_PART:
        problems.append(f"it is longer than {LONG_PART} words")
    return problems


def _line_problems(kind: str, lines: list[dict]) -> list[str]:
    out = []
    for n, ln in enumerate(lines, start=1):
        style = _line_style(ln["text"])
        if style:
            out.append(f"line {n}: {style}")
        if kind == "topic" and _needs_source(ln):
            out.append(f"line {n}: it states a fact and names no paragraph")
    return out


def _needs_source(ln: dict) -> bool:
    return ln["speaker"] == "teacher" and ln["kind"] in STATES_FACTS and not ln["paragraphIds"] and not ln["outside"] and len(ln["text"].split()) > 8


def _unknown_numbers(text: str, known: set[float]) -> list[float]:
    """Numbers the chapter does not have. One, two and three are everyday words ("two ends"), so they pass."""
    return sorted(n for n in spoken_numbers(text) if n not in known and n > 3)


def _mark(kind: str, ln: dict, known: set[float]) -> dict | None:
    """The one thing about this line the teacher should look at first, or None."""
    def check(reason: str, message: str) -> dict:
        return {"reason": reason, "message": _cut(message, 300)}
    if ln["outside"]:
        return check("outside_book", f"Not from the chapter: {ln['outside']}")
    if ln["kind"] == "example" and not ln["paragraphIds"]:
        return check("outside_book", "This example is not from the chapter.")
    if ln["kind"] != "signpost" and (odd := _unknown_numbers(ln["text"], known)):
        return check("numbers", "The chapter does not have this number: " + ", ".join(f"{n:g}" for n in odd))
    if kind == "topic" and _needs_source(ln):
        return check("not_in_chapter", "This line does not say where in the chapter it comes from.")
    style = _line_style(ln["text"])
    return check("style", style) if style else None


def _finish(topic_id: str, letter: str, kind: str, lines: list[dict], known: set[float]) -> list[dict]:
    out = []
    for n, ln in enumerate(lines, start=1):
        mark = _mark(kind, ln, known)
        out.append({"id": f"{topic_id}.{letter}{n:02d}", "speaker": ln["speaker"], "kind": ln["kind"], "text": ln["text"],
                    "paragraphIds": ln["paragraphIds"], **({"pauseAfterMs": PAUSE_MS} if ln["pause"] else {}), **({"check": mark} if mark else {})})
    return out


def _flag(lines: list[dict], line_id: str, reason: str, message: str) -> None:
    for ln in lines:
        if ln["id"] == line_id and "check" not in ln:
            ln["check"] = {"reason": reason, "message": _cut(_t(message), 300)}


def _missing_words(words: list[dict], lines: list[dict]) -> list[dict]:
    said = " ".join(ln["text"] for ln in lines).lower()
    return [{"idea": f"The word “{w['word']}” is not explained.",
             "line": {"speaker": "teacher", "kind": "explain", "text": _cut(f"Here is a new word. {w['word'][:1].upper()}{w['word'][1:]}. {w['meaning']}", MAX_TEXT),
                      "paragraphIds": w["paragraphIds"][:20]}}
            for w in words if w["meaning"] and w["word"].lower() not in said]


def _second_look(provider: LlmProvider, topic: dict, paragraphs: list[dict], missing: list[dict]) -> None:
    """A second AI pass compares the part with the chapter. If it does not finish, the teacher is told so."""
    lines = topic["lines"] + topic["again"]
    valid = {p["id"] for p in paragraphs}
    data = {"ideas": topic.get("ideas", []), "lines": [{"id": ln["id"], "speaker": ln["speaker"], "text": ln["text"]} for ln in lines]}
    system, prompt = prompts.render("lesson_check", "en", data, chapter=prompts.chapter_block(paragraphs))
    try:
        out = provider.generate_json(task="lesson_check", tier="bulk", system=system, prompt=prompt, schema=LessonCheckOut)
    except InvalidOutput:
        _flag(lines, topic["lines"][0]["id"], "not_in_chapter", "The automatic check against the chapter did not finish. Please compare this part with the book.")
        return
    for problem in out.unsupported:
        _flag(lines, problem.id, "not_in_chapter", problem.problem or "The chapter does not say this.")
    for m in out.missing:
        idea, text, cites = _t(m.idea), _t(m.text), [i for i in dict.fromkeys(m.paragraphIds) if i in valid][:20]
        if idea and text and cites and len(text) <= MAX_TEXT:
            missing.append({"idea": _cut(idea, 300), "line": {"speaker": "teacher", "kind": "explain", "text": text, "paragraphIds": cites}})


def write_topic(provider: LlmProvider, draft: dict, topic_id: str, checked_only: bool = True) -> dict:
    """The lesson with one part written. The other parts are not touched; any approval is gone."""
    if checked_only and not ready(draft):
        raise NotReady("Check the English first. The audio lesson is written from the English of the chapter.")
    lesson = copy.deepcopy(draft["lesson"])
    topics = lesson["topics"]
    at = next(n for n, t in enumerate(topics) if t["id"] == topic_id)
    topic, kind = topics[at], topics[at]["kind"]
    every = english_paragraphs(draft)
    real = [t for t in topics if t["kind"] == "topic"]
    wanted = set(topic["paragraphIds"]) if kind == "topic" else {p["id"] for p in every}
    paragraphs = [p for p in every if p["id"] in wanted]
    if not paragraphs:
        raise NotReady("The text this part was made from is gone. Make the audio lesson again.")
    words = _words(draft, wanted) if kind == "topic" else []

    data: dict = {"title": _t(draft["content"]["title"]["source"]), "ideas": topic.get("ideas", []),
                  "words": [{"word": w["word"], "meaning": w["meaning"]} for w in words]}
    if kind == "topic":
        data |= {"wrongIdea": topic.get("wrongIdea", ""), "example": topic.get("example", "")}
    else:
        data |= {"hook": topic.get("example", ""), "topics": [{"title": t["title"], "ideas": t.get("ideas", [])} for t in real]}
    if kind == "closing":
        data["mistakes"] = [{"question": _t(q["stem"]), "mistake": _t(o["text"]), "answer": _t(o["ifChosen"])}
                            for q in (draft.get("english") or {}).get("quiz", []) for o in q["options"] if o.get("ifChosen")][:12]
    follows = topics[at + 1] if at + 1 < len(topics) else None
    shape = SHAPES[kind].format(number=real.index(topic) + 1 if kind == "topic" else 0, count=len(real), title=topic["title"], **LESSON_SPEAKERS,
                                next=f"the next topic, {follows['title']}" if follows and follows["kind"] == "topic" else "the last part, where doubts are cleared")

    valid, note, best = {p["id"] for p in paragraphs}, "", None
    for _ in range(2):
        system, prompt = prompts.render("lesson_topic", "en", data, chapter=prompts.chapter_block(paragraphs), shape=shape, retry_note=note, **LESSON_SPEAKERS)
        out = provider.generate_json(task="lesson_topic", tier="hard", system=system, prompt=prompt, schema=LessonPartOut)
        lines, again = _clean(out.lines, valid), _clean(out.again, valid) if kind == "topic" else []
        whole = _part_problems(kind, lines, again)
        problems = whole + _line_problems(kind, lines)
        if len(lines) >= 3 and (best is None or len(problems) < len(best[3])):
            best = (lines, again, whole, problems)
        if not problems:
            break
        note = "RETRY. Your last version of this part had these problems: " + "; ".join(problems[:12]) + ". Write the whole part again without them."
    if best is None:
        raise InvalidOutput("lesson_topic: no usable lines")
    lines, again, whole, _problems = best

    known = set().union(*(spoken_numbers(p["text"]) for p in paragraphs), spoken_numbers(data["title"]))
    if kind != "topic":
        known |= {float(n) for n in range(1, 13)}  # "there are six short topics", "five quick questions"
    topic["lines"] = _finish(topic_id, "l", kind, lines, known)
    topic["again"] = _finish(topic_id, "a", kind, again, known)
    for n in _uncorrected(lines):
        topic["lines"][n]["check"] = {"reason": "uncorrected", "message": "This wrong idea is never put right in this part."}
    left = [p for p in whole if p != "a wrong idea is never corrected"]
    if left:
        free = next((ln for ln in topic["lines"] if "check" not in ln), None)
        if free:
            free["check"] = {"reason": "style", "message": _cut("Please check this part: " + "; ".join(left) + ".", 300)}
    missing = _missing_words(words, topic["lines"])
    _second_look(provider, topic, paragraphs, missing)
    topic.pop("missing", None)
    if missing:
        topic["missing"] = missing[:12]
    topic.pop("stale", None)
    lesson.pop("approvedBy", None)
    lesson.pop("approvedAt", None)
    return lesson


def write_whole_lesson(provider: LlmProvider, draft: dict, tick: Callable[[float], None] = lambda f: None) -> dict:
    """The draft with its audio lesson written, so that one upload gives the teacher everything to check.

    The draft never fails because of the lesson. A part the AI cannot write is left empty for the teacher to make in the
    editor; when the quota runs out or the service is away, the parts after it are left empty too."""
    if draft["content"]["targetLanguage"] != "en" and not draft.get("english"):
        return draft  # there is no English to write it from yet
    try:
        made = {**draft, "lesson": plan_lesson(provider, draft, checked_only=False)}
    except (NotReady, InvalidOutput, QuotaExhausted, UpstreamUnavailable):
        return draft
    ids = [t["id"] for t in made["lesson"]["topics"]]
    for number, topic_id in enumerate(ids, start=1):
        try:
            made = {**made, "lesson": write_topic(provider, made, topic_id, checked_only=False)}
        except (NotReady, InvalidOutput):
            pass
        except (QuotaExhausted, UpstreamUnavailable):
            break
        tick(number / len(ids))
    return made


# ---------------------------------------------------------------- recording and packing

def every_line(lesson: dict) -> list[dict]:
    return [ln for t in lesson["topics"] for ln in (*t["lines"], *t["again"])]


def publishable(draft: dict) -> bool:
    """The teacher approved this lesson and nothing is left open. The studio keeps the same rules (lib/lesson.ts)."""
    lesson = draft.get("lesson")
    if not lesson or not lesson.get("approvedBy"):
        return False
    return (all(t["lines"] and not t.get("stale") and not t.get("missing") for t in lesson["topics"])
            and all(ln["text"].strip() and (ln.get("check") or {"accepted": True}).get("accepted") for ln in every_line(lesson)))


def ready_name(speaker: str, text: str) -> str:
    """The file name of a line that was recorded beforehand."""
    return hashlib.sha256(f"{speaker}|{_t(text)}".encode()).hexdigest()


def ready_made(data_dir: Path, speaker: str, text: str) -> tuple[Path, int, list[str]] | None:
    """The clip of a line of a prepared chapter (app/jobs/prepared.py) whose words are unchanged. It costs nothing."""
    name = ready_name(speaker, text)
    for clip in sorted(data_dir.glob(f"prepared/*/lesson/{name}.opus")):
        meta = read_json(clip.with_suffix(".json"))
        if meta:
            return clip, int(meta["durationMs"]), ["prepared-sample"]
    return None


def record_line(provider: LlmProvider, cache_dir: Path, key_prefix: str, speaker: str, text: str, take: int = 1,
                language: str = "en") -> tuple[Path, int, list[str]]:
    """The clip of one line: from the cache, or recorded now and kept. The teacher hears the same clip students get.

    Without a Gemini key, the Indian languages are recorded with the offline voices (app/voices.py)."""
    text = _t(text)
    ready = ready_made(cache_dir.parent, speaker, text) if take == 1 and language == "en" else None
    if ready:
        return ready
    offline = language != "en" and provider.name != "gemini" and voices.has(language)
    if language != "en":
        key_prefix = voices.voice_key(language) if offline else f"{key_prefix}|{language}"
    digest = hashlib.sha256(f"lesson|{key_prefix}|{speaker}|{take}|{text}".encode()).hexdigest()
    clip, info = cache_dir / f"{digest}.opus", cache_dir / f"{digest}.json"
    meta = read_json(info) if clip.is_file() else None
    if meta:
        return clip, int(meta["durationMs"]), list(meta.get("models", []))
    cache_dir.mkdir(parents=True, exist_ok=True)
    for _ in range(2):
        wav = voices.speak(text, language, speaker) if offline else provider.tts(text, language=language, voice=speaker)
        problem = recording_problem(wav, len(text.split()))
        if not problem:
            ms = wav_to_opus(wav, clip)
            models = voices.model_names(language) if offline else [provider.tts_model()]
            write_json(info, {"durationMs": ms, "models": models})
            return clip, ms, models
    raise InvalidOutput(f"lesson line could not be recorded: {problem}")


def run_lesson(provider: LlmProvider, draft: dict, pack_dir: Path, tick: Callable[[float], None], cache_dir: Path, key_prefix: str,
               language: str = "en") -> list[str]:
    """Record every line and write media/lesson.json (lesson.<code>.json for another language, whose words are already in
    draft.lesson). A quota pause resumes from the cache."""
    lesson = draft["lesson"]
    mark = "" if language == "en" else f".{language}"
    total, done, models = len(every_line(lesson)), 0, set()
    topics = []
    (pack_dir / "audio").mkdir(parents=True, exist_ok=True)
    for t in lesson["topics"]:
        parts: dict[str, list[dict]] = {"lines": [], "again": []}
        for part, made in parts.items():
            for ln in t[part]:
                try:
                    clip, ms, used = record_line(provider, cache_dir, key_prefix, ln["speaker"], ln["text"], ln.get("take", 1), language)
                except InvalidOutput as exc:
                    raise JobFailure("upstream_unavailable", f"Line {ln['id']} of the audio lesson could not be recorded. Try the build again, "
                                                             f"or change its words. ({exc})") from exc
                file = f"audio/lesson{mark}.{ln['id']}.opus"
                shutil.copyfile(clip, pack_dir / file)
                models.update(used)
                made.append({"id": ln["id"], "speaker": ln["speaker"], "kind": ln["kind"], "text": _t(ln["text"]), "paragraphIds": ln["paragraphIds"],
                             **({"pauseAfterMs": ln["pauseAfterMs"]} if ln.get("pauseAfterMs") else {}), "file": file, "durationMs": ms})
                done += 1
                tick(done / total)
        topics.append({"id": t["id"], "kind": t["kind"], "title": t["title"], **parts})
    (pack_dir / "media").mkdir(parents=True, exist_ok=True)
    write_json(pack_dir / lesson_file(language), {"schemaVersion": "1.0", "chapterId": draft["chapterId"], "language": language,
                                        "speakers": lesson["speakers"], "topics": topics})
    return sorted(models)


def lesson_file(language: str = "en") -> str:
    return LESSON_FILE if language == "en" else LESSON_FILE.replace("lesson.json", f"lesson.{language}.json")


def drop_lesson(pack_dir: Path) -> None:
    """Remove a lesson that was only partly recorded, so the pack does not list clips nobody can play."""
    for path in (pack_dir / "audio").glob("lesson.*.opus"):
        path.unlink()
    for path in (pack_dir / "media").glob("lesson*.json"):
        path.unlink()
