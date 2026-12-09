from __future__ import annotations

import json

from conftest import ADMIN, CHAPTER, CODE, golden_files, golden_zip
from fastapi.testclient import TestClient

CLASS_BODY = {"name": "Class 10 Science (Hindi medium)", "subject": "Science", "grade": 10, "language": "hi"}


def test_class_index_etag_and_304(loaded: TestClient, openapi) -> None:
    first = loaded.get(f"/v1/classes/{CODE}")
    openapi.check(first, "/v1/classes/{classCode}", "get")
    assert first.status_code == 200
    assert first.headers["cache-control"] == "no-cache"
    etag = first.headers["etag"]
    assert etag.startswith('"') and not etag.startswith("W/")
    again = loaded.get(f"/v1/classes/{CODE}", headers={"If-None-Match": etag})
    assert again.status_code == 304 and again.content == b"" and again.headers["etag"] == etag
    assert loaded.get(f"/v1/classes/{CODE}", headers={"If-None-Match": '"other", ' + etag}).status_code == 304
    assert loaded.get(f"/v1/classes/{CODE}", headers={"If-None-Match": '"other"'}).status_code == 200
    # a change to the index changes the ETag
    loaded.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 2, "changelog": "Fixed a typo"}, headers=ADMIN)
    changed = loaded.get(f"/v1/classes/{CODE}", headers={"If-None-Match": etag})
    assert changed.status_code == 200 and changed.headers["etag"] != etag


def test_class_index_shape_after_assign(loaded: TestClient) -> None:
    index = loaded.get(f"/v1/classes/{CODE}").json()
    assert index["classCode"] == CODE and index["teacherName"] == "Mrs. Lakshmi"
    (chapter,) = index["chapters"]
    assert chapter["chapterId"] == CHAPTER and chapter["version"] == 1
    assert chapter["title"] == "How plants make food"
    assert chapter["manifestUrl"] == f"/packs/{CHAPTER}/1/manifest.json"
    assert chapter["clientBytes"] == 20936 and chapter["publishedAt"].endswith("Z")
    assert chapter.get("changelog") == json.loads(golden_files(1)["manifest.json"]).get("changelog")  # falls back to the manifest


def test_assign_v2_updates_the_entry_and_keeps_one_chapter(loaded: TestClient, openapi) -> None:
    body = {"version": 2, "changelog": "Fixed a typo"}
    response = loaded.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json=body, headers=ADMIN)
    openapi.check(response, "/v1/classes/{classCode}/chapters/{chapterId}", "put")
    (chapter,) = response.json()["chapters"]
    assert chapter["version"] == 2 and chapter["changelog"] == "Fixed a typo"
    assert chapter["manifestUrl"].endswith("/2/manifest.json")


def test_unknown_class_is_404_problem(client: TestClient, openapi) -> None:
    for code in ("ZZZZZZ", "bad", "k7m2qx"):
        response = client.get(f"/v1/classes/{code}")
        openapi.check(response, "/v1/classes/{classCode}", "get")
        assert response.status_code == 404 and response.json()["code"] == "not_found"


def test_upsert_keeps_existing_chapters_and_validates_body(loaded: TestClient, openapi) -> None:
    renamed = {**CLASS_BODY, "name": "Renamed class"}
    response = loaded.put(f"/v1/classes/{CODE}", json=renamed, headers=ADMIN)
    openapi.check(response, "/v1/classes/{classCode}", "put")
    assert response.status_code == 200 and response.json()["name"] == "Renamed class"
    assert len(response.json()["chapters"]) == 1 and "teacherName" not in response.json()

    for bad in ({**CLASS_BODY, "grade": 13}, {**CLASS_BODY, "language": "en"}, {**CLASS_BODY, "extra": 1},
                {"name": "x"}):
        invalid = loaded.put(f"/v1/classes/{CODE}", json=bad, headers=ADMIN)
        assert invalid.status_code == 422 and invalid.json()["code"] == "validation_failed"
        assert invalid.json()["errors"]
    assert loaded.put("/v1/classes/short", json=CLASS_BODY, headers=ADMIN).status_code == 422

    switched = loaded.put(f"/v1/classes/{CODE}", json={**CLASS_BODY, "language": "ta"}, headers=ADMIN)
    assert switched.status_code == 409


def test_class_writes_need_admin(client: TestClient, openapi) -> None:
    response = client.put(f"/v1/classes/{CODE}", json=CLASS_BODY)
    openapi.check(response, "/v1/classes/{classCode}", "put")
    assert response.status_code == 401
    response = client.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 1})
    openapi.check(response, "/v1/classes/{classCode}/chapters/{chapterId}", "put")
    assert response.status_code == 401
    # authentication is checked before the body is validated
    assert client.put(f"/v1/classes/{CODE}", json={"junk": 1}).status_code == 401


def test_assign_unknown_pack_or_class_is_404(client: TestClient, openapi) -> None:
    client.put(f"/v1/classes/{CODE}", json=CLASS_BODY, headers=ADMIN)
    missing = client.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN)
    openapi.check(missing, "/v1/classes/{classCode}/chapters/{chapterId}", "put")
    assert missing.status_code == 404
    client.post("/v1/packs", content=golden_zip(1), headers=ADMIN)
    assert client.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 5}, headers=ADMIN).status_code == 404
    assert client.put(f"/v1/classes/QQQQQQ/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN).status_code == 404
    assert client.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 0}, headers=ADMIN).status_code == 422


def test_class_language_must_match_the_pack(client: TestClient, openapi) -> None:
    client.put(f"/v1/classes/{CODE}", json={**CLASS_BODY, "language": "ta"}, headers=ADMIN)
    client.post("/v1/packs", content=golden_zip(1), headers=ADMIN)
    response = client.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN)
    openapi.check(response, "/v1/classes/{classCode}/chapters/{chapterId}", "put")
    assert response.status_code == 422 and response.json()["code"] == "validation_failed"
    assert client.get(f"/v1/classes/{CODE}").json()["chapters"] == []


def test_health(client: TestClient, openapi) -> None:
    response = client.get("/v1/health")
    openapi.check(response, "/v1/health", "get")
    assert response.json() == {"status": "ok"}
    unknown = client.get("/v1/nothing")
    assert unknown.status_code == 404 and unknown.headers["content-type"] == "application/problem+json"
