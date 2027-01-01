"""The chapter in more languages: what is made, what is made again, what is flagged and what reaches the pack."""
import copy
import io
import json
import zipfile

import pytest

from app.stages import localize
from tests.conftest import (
    approve,
    assert_problem,
    build_request,
    contract_errors,
    make_draft,
    running,
    wait_job,
)
from tests.test_flow import validate_zip
from tests.test_lesson import accept, full_lesson


@pytest.fixture(scope="module")
def lesson_draft(tmp_path_factory) -> dict:
    with running(tmp_path_factory.mktemp("languages")) as c:
        return full_lesson(c)


def post(client, draft: dict, language: str):
    return client.post(f"/v1/drafts/{draft['draftId']}/translations/{language}", json={"draft": draft})


def test_a_new_language_needs_the_english_first_and_english_is_not_a_translation(tmp_path, lesson_draft):
    with running(tmp_path / "d") as c:
        assert_problem(post(c, lesson_draft, "en"), 422, "validation_failed")
        draft = copy.deepcopy(lesson_draft)
        del draft["english"]
        assert "English" in assert_problem(post(c, draft, "te"), 422, "validation_failed")["detail"]


def test_every_line_is_made_once_and_only_changed_lines_again(tmp_path, lesson_draft):
    with running(tmp_path / "d") as c:
        r = post(c, lesson_draft, "te")
        assert r.status_code == 200, r.text
        draft, made = r.json()["draft"], r.json()["made"]
        assert contract_errors("schemas/draft.schema.json", draft) == []
        assert made and localize.todo(draft, "te") == []
        assert set(draft["translations"]["te"]["strings"]) == set(dict(localize.walk(localize.view(draft, "te"))))
        assert not localize.publishable(draft, "te")  # nobody has read it yet

        draft["translations"]["te"]["checked"] = True
        assert localize.publishable(draft, "te")
        assert post(c, draft, "te").json()["made"] == []  # nothing changed, and the approval stays

        draft["english"]["summary"]["text"] += " One more sentence."
        assert localize.todo(draft, "te") == ["summary/text"]
        assert not localize.publishable(draft, "te")
        again = post(c, draft, "te").json()
        assert again["made"] == ["summary/text"] and "checked" not in again["draft"]["translations"]["te"]


def test_the_class_language_only_needs_the_voice_lesson(tmp_path, lesson_draft):
    draft = copy.deepcopy(lesson_draft)
    draft.pop("translations", None)  # the draft came with it; start from none
    with running(tmp_path / "d") as c:
        made = post(c, draft, "hi").json()["made"]
        assert made and {p.split("/")[0] for p in made} <= set(localize.LESSON_SECTIONS)


def test_lines_written_by_hand_are_used_before_any_model(tmp_path, lesson_draft):
    data = tmp_path / "d"
    title = lesson_draft["content"]["title"]["source"]
    (data / "memory").mkdir(parents=True)
    (data / "memory" / "te.json").write_text(json.dumps({title: "చేతితో రాసిన శీర్షిక"}, ensure_ascii=False), encoding="utf-8")
    with running(data) as c:
        draft = post(c, lesson_draft, "te").json()["draft"]
        assert draft["translations"]["te"]["strings"]["title/title"] == "చేతితో రాసిన శీర్షిక"


@pytest.mark.parametrize(("english", "text", "language", "found"), [
    ("Rub it 30 times.", "30 సార్లు రుద్దండి.", "te", False),
    ("Rub it 30 times.", "3 సార్లు రుద్దండి.", "te", True),
    ("A magnet pulls iron.", "A magnet pulls iron.", "kn", True),
    ("A magnet pulls iron.", "ಅಯಸ್ಕಾಂತ ಕಬ್ಬಿಣವನ್ನು ಎಳೆಯುತ್ತದೆ.", "kn", False),
    ("A magnet pulls iron.", "  ", "kn", True),
])
def test_what_code_can_see_is_wrong(english, text, language, found):
    assert bool(localize.problems(english, text, language)) == found


def test_the_pack_carries_only_the_languages_the_teacher_approved(tmp_path):
    with running(tmp_path / "d") as c:
        draft = accept(full_lesson(c))  # the build needs the pictures on this server
        for code in ("hi", "te", "kn"):
            draft = post(c, draft, code).json()["draft"]
        draft["translations"]["hi"]["checked"] = True
        draft["translations"]["te"]["checked"] = True  # kn is made but not approved
        r = c.post("/v1/jobs", json=build_request(approve(draft), options={"audioLevels": ["simple"], "embeddings": False}))
        assert r.status_code == 202, r.text
        job = r.json()
        done = wait_job(c, job["jobId"])
        assert done["status"] == "succeeded", done
        data = c.get(done["result"]["artifactUrl"]).content
    assert "0 error(s)" in validate_zip(data, tmp_path)
    pack = zipfile.ZipFile(io.BytesIO(data))
    names = set(pack.namelist())
    assert "media/lang.te.json" in names and "media/lesson.te.json" in names
    assert not [n for n in names if ".kn." in n]
    assert "media/lang.hi.json" not in names  # the class language is the chapter itself

    text = json.loads(pack.read("media/lang.te.json"))
    assert contract_errors("schemas/lang.schema.json", text) == []
    content = json.loads(pack.read("content.json"))
    ids = {s["id"] for p in content["paragraphs"] if p["kind"] != "equation" for s in p["sentences"]}
    assert {s["id"] for s in text["content"]["sentences"]} == ids

    lesson = json.loads(pack.read("media/lesson.te.json"))
    assert contract_errors("schemas/lesson.schema.json", lesson) == []
    assert lesson["language"] == "te"
    files = {ln["file"] for t in lesson["topics"] for ln in (*t["lines"], *t["again"])}
    assert files == {n for n in names if n.startswith("audio/lesson.te.")}


def test_languages_chosen_when_the_chapter_is_made_are_in_the_first_draft(tmp_path):
    with running(tmp_path / "d") as c:
        draft = make_draft(c, languages=["te", "hi", "te"])  # hi is the class language: only the voice lesson is added for it
        assert list(draft["translations"]) == ["hi", "te"]
        assert localize.todo(draft, "te") == [] and localize.todo(draft, "hi") == []
        assert {p.split("/")[0] for p in draft["translations"]["hi"]["strings"]} <= set(localize.LESSON_SECTIONS)
        assert contract_errors("schemas/draft.schema.json", draft) == []
