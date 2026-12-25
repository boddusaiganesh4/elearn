"""Layout v2 (plan 6.12): packs stored per class, so two classes can publish the same chapterId independently."""
from __future__ import annotations

import sys
from pathlib import Path

from conftest import ADMIN, CHAPTER, SERVICE, golden_zip, valid_variant
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import export_static  # noqa: E402

CLASS_BODY = {"name": "Class 7 Science", "subject": "Science", "grade": 7, "language": "hi"}


def make_class(client: TestClient, code: str) -> None:
    assert client.put(f"/v1/classes/{code}", json=CLASS_BODY, headers=ADMIN).status_code == 200


def test_two_classes_publish_the_same_chapter_id_without_colliding(client: TestClient, openapi) -> None:
    make_class(client, "AAAAA1")
    make_class(client, "BBBBB2")
    a = client.post("/v1/classes/AAAAA1/packs", content=golden_zip(1), headers=ADMIN)
    openapi.check(a, "/v1/classes/{classCode}/packs", "post")
    assert a.status_code == 201
    assert a.json()["manifestUrl"] == f"/class-packs/AAAAA1/{CHAPTER}/1/manifest.json"
    # Same chapterId and version, different content, other class: accepted (v1 layout would answer 409).
    b = client.post("/v1/classes/BBBBB2/packs", content=valid_variant(1, " (B)"), headers=ADMIN)
    assert b.status_code == 201 and b.json()["contentHash"] != a.json()["contentHash"]
    # Versions count per class: class A goes on to 2, class B still has only 1.
    assert client.post("/v1/classes/AAAAA1/packs", content=golden_zip(2), headers=ADMIN).status_code == 201
    assert client.post("/v1/classes/BBBBB2/packs", content=golden_zip(1), headers=ADMIN).status_code == 409
    # Re-upload of identical bytes is idempotent.
    assert client.post("/v1/classes/AAAAA1/packs", content=golden_zip(1), headers=ADMIN).status_code == 200


def test_assign_points_the_class_index_at_its_own_pack(client: TestClient, openapi) -> None:
    make_class(client, "AAAAA1")
    client.post("/v1/classes/AAAAA1/packs", content=golden_zip(1), headers=ADMIN)
    r = client.put(f"/v1/classes/AAAAA1/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN)
    assert r.status_code == 200
    entry = r.json()["chapters"][0]
    assert entry["manifestUrl"] == f"/class-packs/AAAAA1/{CHAPTER}/1/manifest.json"
    manifest = client.get(entry["manifestUrl"])
    assert manifest.status_code == 200 and manifest.json()["chapterId"] == CHAPTER
    assert manifest.headers["cache-control"] == "public, max-age=31536000, immutable"
    # Client files are public, server files only on the internal route.
    base = entry["manifestUrl"].rsplit("/", 1)[0]
    assert client.get(f"{base}/content.json").status_code == 200
    assert client.get(f"{base}/embeddings.json").status_code == 404
    assert client.get(f"/internal{base}/embeddings.json").status_code == 401
    assert client.get(f"/internal{base}/embeddings.json", headers=SERVICE).status_code == 200
    # Another class cannot see this class's pack through its own prefix.
    make_class(client, "BBBBB2")
    assert client.get(f"/class-packs/BBBBB2/{CHAPTER}/1/manifest.json").status_code == 404
    assert client.put(f"/v1/classes/BBBBB2/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN).status_code == 404


def test_v1_packs_still_work_for_classes_that_use_them(client: TestClient) -> None:
    make_class(client, "AAAAA1")
    assert client.post("/v1/packs", content=golden_zip(1), headers=ADMIN).status_code == 201
    entry = client.put(f"/v1/classes/AAAAA1/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN).json()["chapters"][0]
    assert entry["manifestUrl"] == f"/packs/{CHAPTER}/1/manifest.json"


def test_class_upload_needs_admin_a_valid_code_and_an_existing_class(client: TestClient) -> None:
    assert client.post("/v1/classes/AAAAA1/packs", content=golden_zip(1)).status_code == 401
    assert client.post("/v1/classes/bad/packs", content=golden_zip(1), headers=ADMIN).status_code == 422
    assert client.post("/v1/classes/ZZZZZ9/packs", content=golden_zip(1), headers=ADMIN).status_code == 404


def test_paths_cannot_escape_the_class_tree(client: TestClient) -> None:
    make_class(client, "AAAAA1")
    client.post("/v1/classes/AAAAA1/packs", content=golden_zip(1), headers=ADMIN)
    for path in (
        f"/class-packs/AAAAA1/{CHAPTER}/1/../../../classes/AAAAA1.json",
        f"/class-packs/aaaaa1/{CHAPTER}/1/manifest.json",
        f"/class-packs/AAAAA1/{CHAPTER}/0/manifest.json",
        "/class-packs/AAAAA1/Bad_Id/1/manifest.json",
    ):
        assert client.get(path).status_code == 404, path


def test_restart_and_static_export_include_class_packs(client: TestClient, settings, tmp_path: Path) -> None:
    make_class(client, "AAAAA1")
    client.post("/v1/classes/AAAAA1/packs", content=golden_zip(1), headers=ADMIN)
    out = tmp_path / "site"
    counts = export_static.export(settings.data_dir, out)
    assert (out / "class-packs" / "AAAAA1" / CHAPTER / "1" / "manifest.json").is_file()
    assert not (out / "class-packs" / "AAAAA1" / CHAPTER / "1" / "embeddings.json").exists()
    assert "/class-packs/*" in (out / "_headers").read_text(encoding="utf-8")
    assert counts["files"] > 1


def test_a_class_moving_from_v1_continues_its_version_numbers(client: TestClient) -> None:
    make_class(client, "AAAAA1")
    assert client.post("/v1/packs", content=golden_zip(1), headers=ADMIN).status_code == 201
    client.put(f"/v1/classes/AAAAA1/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN)
    # The class lists v1 (layout v1), so its first class pack must be version 2, not 1.
    assert client.post("/v1/classes/AAAAA1/packs", content=golden_zip(1), headers=ADMIN).status_code == 409
    r = client.post("/v1/classes/AAAAA1/packs", content=golden_zip(2), headers=ADMIN)
    assert r.status_code == 201 and r.json()["manifestUrl"] == f"/class-packs/AAAAA1/{CHAPTER}/2/manifest.json"
    entry = client.put(f"/v1/classes/AAAAA1/chapters/{CHAPTER}", json={"version": 2}, headers=ADMIN).json()["chapters"][0]
    assert entry["manifestUrl"] == f"/class-packs/AAAAA1/{CHAPTER}/2/manifest.json"


def test_the_class_index_says_which_chapters_have_an_audio_lesson(client: TestClient, openapi) -> None:
    make_class(client, "AAAAA1")
    for version in range(1, 6):  # only the fifth sample has a lesson
        assert client.post("/v1/classes/AAAAA1/packs", content=golden_zip(version), headers=ADMIN).status_code == 201
    for version, wanted in ((5, True), (4, None)):
        r = client.put(f"/v1/classes/AAAAA1/chapters/{CHAPTER}", json={"version": version}, headers=ADMIN)
        openapi.check(r, "/v1/classes/{classCode}/chapters/{chapterId}", "put")
        assert r.json()["chapters"][0].get("audioLesson") is wanted
