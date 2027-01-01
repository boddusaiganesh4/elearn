"""The audio lesson: plan, one part at a time, the checks of plan 7.1, recording and the pack."""
import copy
import io
import json
import wave
import zipfile

import pytest

from app.llm.adapter import InvalidOutput, QuotaExhausted
from app.llm.fake import FakeProvider
from app.llm.schemas import LessonPartOut
from app.stages import lesson as stage
from app.util.sound import recording_problem
from app.util.spoken import spoken_numbers
from tests.conftest import (
    approve,
    assert_problem,
    build_request,
    contract_errors,
    make_draft,
    make_settings,
    response_errors,
    running,
    wait_job,
)


def checked(draft: dict) -> dict:
    draft["english"]["checked"] = True
    return draft


def post(client, draft: dict, step: str, topic: str | None = None):
    return client.post(f"/v1/drafts/{draft['draftId']}/lesson", json={"draft": draft, "step": step, **({"topicId": topic} if topic else {})})


def full_lesson(client) -> dict:
    draft = checked(make_draft(client))
    draft = post(client, draft, "plan").json()["draft"]
    for topic in list(draft["lesson"]["topics"]):
        r = post(client, draft, "write", topic["id"])
        assert r.status_code == 200, r.text
        draft = r.json()["draft"]
    return draft


def accept(draft: dict) -> dict:
    """What the studio does when the teacher has looked at everything and presses Approve lesson."""
    for t in draft["lesson"]["topics"]:
        t.pop("missing", None)
        for ln in (*t["lines"], *t["again"]):
            if "check" in ln:
                ln["check"]["accepted"] = True
    draft["lesson"] |= {"approvedBy": "Priya Menon", "approvedAt": "2026-12-25T10:00:00Z"}
    return draft


def test_a_new_draft_comes_with_the_whole_lesson_for_the_teacher_to_check(tmp_path):
    with running(tmp_path / "d") as c:
        draft = make_draft(c, languages=["te"])
        lesson = draft["lesson"]
        assert contract_errors("schemas/draft.schema.json", draft) == []
        assert [t["kind"] for t in lesson["topics"]][0] == "intro" and all(t["lines"] for t in lesson["topics"])
        assert "approvedBy" not in lesson and not stage.publishable(draft)  # nothing reaches students unread
        assert draft["english"].get("checked") is not True
        # in the class language and in every chosen language, each still to be approved
        for code in ("hi", "te"):
            strings = draft["translations"][code]["strings"]
            assert all(strings.get(f"lesson/{ln['id']}/text") for ln in stage.every_line(lesson)), code
            assert "checked" not in draft["translations"][code]


def test_running_out_of_quota_in_the_lesson_keeps_what_is_written(tmp_path, monkeypatch):
    real, written_parts = FakeProvider.generate_json, []

    def two_parts_only(self, *, task, **kw):
        if task == "lesson_topic":
            written_parts.append(task)
            if len(written_parts) > 2:
                raise QuotaExhausted(self.retry_at_on_quota())
        return real(self, task=task, **kw)

    monkeypatch.setattr(FakeProvider, "generate_json", two_parts_only)
    with running(tmp_path / "d") as c:
        draft = make_draft(c)  # the draft still succeeds
        topics = draft["lesson"]["topics"]
        assert [bool(t["lines"]) for t in topics] == [True, True] + [False] * (len(topics) - 2)


@pytest.fixture(scope="module")
def written(tmp_path_factory) -> dict:
    with running(tmp_path_factory.mktemp("lesson")) as c:
        return full_lesson(c)


def test_the_lesson_needs_checked_english(tmp_path):
    with running(tmp_path / "d") as c:
        draft = make_draft(c)
        del draft["lesson"]  # as a draft made before lessons came with the draft
        assert "Check the English first" in assert_problem(post(c, draft, "plan"), 422, "validation_failed")["detail"]
        checked(draft)
        r = post(c, draft, "plan")
        assert r.status_code == 200 and response_errors("/v1/drafts/{draftId}/lesson", "post", 200, "application/json", r.json()) == []
        lesson = r.json()["draft"]["lesson"]
        assert lesson["speakers"] == {"teacher": "Priya Menon", "student": "Ravi"}
        kinds = [t["kind"] for t in lesson["topics"]]
        assert kinds[0] == "intro" and kinds[-1] == "closing" and set(kinds[1:-1]) == {"topic"}
        assert all(t["lines"] == [] for t in lesson["topics"])
        used = {i for t in lesson["topics"] for i in t["paragraphIds"]}
        assert used == {p["id"] for p in draft["content"]["paragraphs"] if p["kind"] != "heading"}  # nothing of the chapter is lost
        assert_problem(post(c, r.json()["draft"], "write", "t99"), 404, "not_found")
        assert_problem(post(c, draft, "write", "t01"), 404, "not_found")


def test_every_part_is_written_with_ids_pauses_and_marks(written):
    lesson = written["lesson"]
    assert contract_errors("schemas/draft.schema.json", written) == []
    valid = {p["id"] for p in written["content"]["paragraphs"]}
    for t in lesson["topics"]:
        assert [ln["id"] for ln in t["lines"]] == [f"{t['id']}.l{n:02d}" for n in range(1, len(t["lines"]) + 1)]
        assert all(set(ln["paragraphIds"]) <= valid for ln in t["lines"])
        assert bool(t["again"]) == (t["kind"] == "topic")
        if t["kind"] != "intro":
            assert any(ln.get("pauseAfterMs") == stage.PAUSE_MS for ln in t["lines"])
    outside = [ln for ln in stage.every_line(lesson) if ln.get("check", {}).get("reason") == "outside_book"]
    assert outside and not any(ln["check"].get("accepted") for ln in outside)  # the teacher sees every example


def test_writing_one_part_leaves_the_others_and_removes_the_approval(tmp_path, written):
    draft = accept(copy.deepcopy(written))
    draft["lesson"]["topics"][1]["stale"] = True
    before = copy.deepcopy(draft["lesson"]["topics"])
    with running(tmp_path / "d") as c:
        after = post(c, draft, "write", "t01").json()["draft"]["lesson"]
    assert "approvedBy" not in after and "stale" not in after["topics"][1]
    assert after["topics"][0] == before[0] and after["topics"][2:] == before[2:]


def test_an_approved_lesson_is_recorded_and_packed(tmp_path, written):
    with running(tmp_path / "d") as c:
        draft = full_lesson(c)

        def build(draft, version):
            done = wait_job(c, c.post("/v1/jobs", json=build_request(approve(draft), key=f"build-key-{version:04d}", version=version, options={"audioLevels": ["simple"], "embeddings": False})).json()["jobId"])
            assert done["status"] == "succeeded", done
            return zipfile.ZipFile(io.BytesIO(c.get(done["result"]["artifactUrl"]).content))

        assert not [n for n in build(draft, 1).namelist() if "lesson" in n]  # not approved: the chapter goes out without it
        ready = accept(draft)
        # what the teacher hears is the clip students get, and it is recorded once
        first = ready["lesson"]["topics"][0]["lines"][0]
        heard = c.post("/v1/speech", json={"text": first["text"], "speaker": first["speaker"]})
        assert heard.status_code == 200 and heard.headers["content-type"] == "audio/ogg" and int(heard.headers["x-duration-ms"]) > 500
        pack = build(ready, 2)
        doc = json.loads(pack.read("media/lesson.json"))
        assert contract_errors("schemas/lesson.schema.json", doc) == []
        assert "check" not in json.dumps(doc) and "approvedBy" not in doc
        lines = stage.every_line(doc)
        assert {ln["file"] for ln in lines} == {n for n in pack.namelist() if n.startswith("audio/lesson.")}
        assert pack.read(lines[0]["file"]) == heard.content
        ready["lesson"]["topics"][1]["stale"] = True
        assert not [n for n in build(ready, 3).namelist() if "lesson" in n]


@pytest.mark.parametrize("spoil", [
    lambda le: le.pop("approvedBy"),
    lambda le: le["topics"][1].update(stale=True),
    lambda le: le["topics"][1]["lines"][0].update(text=" "),
    lambda le: le["topics"][1].update(lines=[]),
    lambda le: le["topics"][1]["lines"][1].update(check={"reason": "numbers", "message": "x"}),
    lambda le: le["topics"][1].update(missing=[{"idea": "x", "line": {}}]),
])
def test_only_a_finished_and_approved_lesson_is_published(written, spoil):
    draft = accept(copy.deepcopy(written))
    assert stage.publishable(draft)
    spoil(draft["lesson"])
    assert not stage.publishable(draft)


def test_speech_for_one_line(tmp_path):
    with running(tmp_path / "d") as c:
        def say(**kw):
            return c.post("/v1/speech", json={"text": "Think of a kitchen.", "speaker": "teacher"} | kw)
        provider = c.app_ref.state.provider
        teacher = say()
        used = provider.total_calls
        assert say().content == teacher.content and provider.total_calls == used  # kept
        assert say(speaker="student").content != teacher.content
        say(take=2)
        assert provider.total_calls == used + 2  # "record again" really records again
        assert_problem(say(text="   "), 422, "validation_failed")
        assert_problem(say(speaker="narrator"), 422, "validation_failed")


# ---------------------------------------------------------------- the checks

class Scripted(FakeProvider):
    """Gives the prepared parts one after another and keeps the prompts it was sent."""

    def __init__(self, settings, *parts):
        super().__init__(settings)
        self.parts, self.prompts = list(parts), []

    def _task_lesson_topic(self, data, lang, paras):
        return self.parts.pop(0) if len(self.parts) > 1 else self.parts[0]

    def _generate(self, *, task, system, **kw):
        self.prompts.append((task, system))
        return super()._generate(task=task, system=system, **kw)


def ln(speaker, kind, text, ids=(), **extra):
    return {"speaker": speaker, "kind": kind, "text": text, "paragraphIds": list(ids), **extra}


GOOD = {"lines": [
    ln("teacher", "signpost", "Topic 1 of 2. Food."), ln("student", "wrong_idea", "Plants eat soil."),
    ln("teacher", "correction", "Let's test it. A plant uses sunlight, water and air.", ["p002"]),
    ln("student", "example", "Like cooking rice?", outside="Cooking rice"),
    ln("teacher", "question", "What does a plant need?", ["p002"], pause=True), ln("teacher", "answer", "Sunlight, water and carbon dioxide.", ["p002"]),
    ln("student", "recap", "Photosynthesis and chlorophyll. I have it.")],
    "again": [ln("teacher", "explain", "Think of a kitchen with a stove.", ["p002"])]}


def write(tmp_path, written, *parts):
    draft = copy.deepcopy(written)
    provider = Scripted(make_settings(tmp_path / "s"), *parts)
    lesson = stage.write_topic(provider, draft, "t01")
    return next(t for t in lesson["topics"] if t["id"] == "t01"), provider


def changed(**at) -> dict:
    """GOOD with some lines replaced: changed(l2=...) replaces the third line."""
    part = copy.deepcopy(GOOD)
    for key, line in at.items():
        part["lines"][int(key[1:])] = line
    return part


def test_a_good_part_is_written_once(tmp_path, written):
    topic, provider = write(tmp_path, written, GOOD)
    assert [t for t, _ in provider.prompts] == ["lesson_topic", "lesson_check"]
    assert [x["id"] for x in topic["lines"] if "check" in x] == ["t01.l04"]  # only the example from outside


def test_a_bad_part_is_written_again_with_the_reasons(tmp_path, written):
    bad = changed(l2=ln("teacher", "correction", "As you can see, it uses sunlight.", ["p002"]))
    topic, provider = write(tmp_path, written, bad, GOOD)
    assert [t for t, _ in provider.prompts].count("lesson_topic") == 2
    assert "look at something" in provider.prompts[1][1]
    assert "As you can see" not in json.dumps(topic)


@pytest.mark.parametrize(("line", "reason"), [
    (ln("teacher", "correction", "Look at this picture of a leaf.", ["p002"]), "style"),
    (ln("teacher", "correction", "Water + air = food.", ["p002"]), "style"),
    (ln("teacher", "correction", "It needs " + "very " * 30 + "much light.", ["p002"]), "style"),
    (ln("teacher", "correction", "A plant drinks forty two litres every day.", ["p002"]), "numbers"),
    (ln("teacher", "correction", "A plant makes food all day and also all night long.", []), "not_in_chapter"),
    (ln("teacher", "correction", "A plant makes food all day and also all night long.", ["p999"]), "not_in_chapter"),
])
def test_what_is_still_wrong_is_marked_for_the_teacher(tmp_path, written, line, reason):
    topic, _ = write(tmp_path, written, changed(l2=line))
    assert topic["lines"][2]["check"]["reason"] == reason


def test_a_wrong_idea_nobody_corrects_is_marked(tmp_path, written):
    part = copy.deepcopy(GOOD)
    part["lines"].append(ln("student", "wrong_idea", "So the moon makes food too."))
    topic, _ = write(tmp_path, written, part)
    assert topic["lines"][-1]["check"]["reason"] == "uncorrected"


def test_words_and_ideas_left_out_are_offered_as_ready_lines(tmp_path, written, monkeypatch):
    monkeypatch.setattr(Scripted, "_task_lesson_check", lambda self, data, lang, paras: {
        "unsupported": [{"id": data["lines"][2]["id"], "problem": "The chapter does not say this."}],
        "missing": [{"idea": "Leaves make food", "text": "The leaves make the food.", "paragraphIds": [paras[0]["id"]]},
                    {"idea": "From nowhere", "text": "x", "paragraphIds": ["p999"]}]}, raising=False)
    topic, _ = write(tmp_path, written, changed(l6=ln("student", "recap", "I have it.")))
    ideas = [m["idea"] for m in topic["missing"]]
    assert "Leaves make food" in ideas and "From nowhere" not in ideas
    assert any("not explained" in i for i in ideas)
    assert topic["lines"][2]["check"]["reason"] == "not_in_chapter"


def test_a_check_that_fails_is_not_silent(tmp_path, written, monkeypatch):
    monkeypatch.setattr(Scripted, "_task_lesson_check", lambda self, *_: {"unsupported": "nonsense"}, raising=False)
    topic, _ = write(tmp_path, written, GOOD)
    assert "did not finish" in topic["lines"][0]["check"]["message"]


def test_a_part_without_usable_lines_is_refused(tmp_path, written):
    with pytest.raises(InvalidOutput):
        write(tmp_path, written, {"lines": [ln("narrator", "explain", "Hello")], "again": []})
    assert LessonPartOut.model_validate(GOOD)


def test_equations_and_pictures_are_given_in_words(written):
    draft = copy.deepcopy(written)
    text = {p["id"]: p["text"] for p in stage.english_paragraphs(draft)}
    kinds = {p["id"]: p["kind"] for p in draft["content"]["paragraphs"]}
    for pid, said in text.items():
        if kinds[pid] == "equation":
            assert said.startswith("Equation, said in words:")
        if kinds[pid] == "figure":
            assert "What it shows:" in said


@pytest.mark.parametrize(("text", "numbers"), [
    ("twenty five centimetres", {25}), ("three point one four, two hundred and six", {3.14, 206}), ("five thousand", {5000}),
    ("1,200 or 3.5 lakh", {1200, 350000}), ("two three", {2, 3}), ("no numbers here", set()), ("nineteen eighty", {19, 80}),
])
def test_numbers_as_they_are_said(text, numbers):
    assert spoken_numbers(text) == numbers


def sound(seconds: float, level: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(level.to_bytes(2, "little") * int(8000 * seconds))
    return buf.getvalue()


def test_silent_and_cut_off_recordings_are_noticed():
    assert recording_problem(sound(3, 5000), 8) is None
    assert recording_problem(sound(3, 10), 8) == "it is silent"
    assert recording_problem(sound(0.5, 5000), 8) == "it is cut off"
    assert "longer" in recording_problem(sound(30, 5000), 8)
    assert "not a sound file" in recording_problem(b"no", 8)


def test_a_ready_recording_is_used_while_the_words_are_unchanged(tmp_path):
    """A prepared chapter comes with its clips, so its lesson needs no AI voice."""
    folder = tmp_path / "prepared" / "sample" / "lesson"
    folder.mkdir(parents=True)
    name = stage.ready_name("teacher", "Hello. I am Priya Menon.")
    (folder / f"{name}.opus").write_bytes(b"clip")
    (folder / f"{name}.json").write_text('{"durationMs": 1200}', encoding="utf-8")

    class NoVoice:
        def tts(self, *_a, **_k):
            raise AssertionError("a ready line must not be recorded")

    cache = tmp_path / "audio-cache"
    clip, ms, models = stage.record_line(NoVoice(), cache, "key", "teacher", "Hello.  I am Priya Menon.")
    assert clip.read_bytes() == b"clip" and ms == 1200 and models == ["prepared-sample"]
    for speaker, text, take in (("teacher", "Hello. I am Priya.", 1), ("student", "Hello. I am Priya Menon.", 1), ("teacher", "Hello. I am Priya Menon.", 2)):
        with pytest.raises(AssertionError):
            stage.record_line(NoVoice(), cache, "key", speaker, text, take)
