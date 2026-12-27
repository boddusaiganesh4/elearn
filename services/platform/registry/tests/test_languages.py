"""The class index says which languages each chapter can be read in, with its title in each."""
from __future__ import annotations

import json

from conftest import ADMIN, CHAPTER, golden_zip
from fastapi.testclient import TestClient
from test_class_packs import make_class

from app.routers.classes import _languages
from app.storage import StoredPack


def test_class_language_title_is_listed(client: TestClient, openapi) -> None:
    make_class(client, "AAAAA1")
    client.post("/v1/classes/AAAAA1/packs", content=golden_zip(1), headers=ADMIN)
    r = client.put(f"/v1/classes/AAAAA1/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN)
    openapi.check(r, "/v1/classes/{classCode}/chapters/{chapterId}", "put")
    entry = r.json()["chapters"][0]
    content = json.loads(client.get(entry["manifestUrl"].replace("manifest.json", "content.json")).content)
    assert entry["languages"] == [{"language": "hi", "title": content["title"]["target"]}]
    assert entry["title"] == content["title"]["source"]


def test_each_approved_language_and_its_lesson(tmp_path) -> None:
    (tmp_path / "media").mkdir()
    (tmp_path / "content.json").write_text(json.dumps({"title": {"source": "Magnets", "target": "चुंबक"}}), encoding="utf-8")
    (tmp_path / "media" / "lang.te.json").write_text(json.dumps({"title": "అయస్కాంతాలు"}), encoding="utf-8")
    names = ["content.json", "media/lang.te.json", "media/lesson.json", "media/lesson.te.json"]
    pack = StoredPack("magnets", 1, {"targetLanguage": "hi"}, "0" * 64, {n: {} for n in names}, tmp_path)
    assert _languages(pack) == [{"language": "hi", "title": "चुंबक"},
                                {"language": "te", "title": "అయస్కాంతాలు", "audioLesson": True}]
