from __future__ import annotations

import io
import zipfile
from dataclasses import replace
from pathlib import Path

from conftest import ADMIN, CHAPTER, CODE, FIXTURES, build_zip, golden_files, golden_zip, make_settings, valid_variant
from fastapi.testclient import TestClient

from app.main import create_app


def upload(client: TestClient, data: bytes, headers: dict[str, str] | None = ADMIN):
    return client.post("/v1/packs", content=data, headers=headers or {})


def test_upload_sequence_v1_v2_conflicts_and_rejections(client: TestClient, openapi, settings) -> None:
    first = upload(client, golden_zip(1))
    openapi.check(first, "/v1/packs", "post")
    assert first.status_code == 201
    info = first.json()
    assert info["chapterId"] == CHAPTER and info["version"] == 1
    assert info["manifestUrl"] == f"/packs/{CHAPTER}/1/manifest.json"
    assert info["clientBytes"] == 20936  # same figure as class-index.example.json

    again = upload(client, golden_zip(1))
    openapi.check(again, "/v1/packs", "post")
    assert again.status_code == 200 and again.json() == info

    second = upload(client, golden_zip(2))
    openapi.check(second, "/v1/packs", "post")
    assert second.status_code == 201 and second.json()["version"] == 2

    different = upload(client, valid_variant(1, " (edited)"))
    openapi.check(different, "/v1/packs", "post")
    assert different.status_code == 409 and different.json()["code"] == "conflict"

    skipped = upload(client, valid_variant(2, " (third)"))
    assert skipped.status_code == 409  # version 2 is stored with another hash

    tampered = upload(client, (FIXTURES / "invalid-hash-mismatch.zip").read_bytes())
    openapi.check(tampered, "/v1/packs", "post")
    assert tampered.status_code == 422 and tampered.json()["code"] == "hash_mismatch"
    assert any("content.json" in e["path"] for e in tampered.json()["errors"])
    assert not (settings.data_dir / "packs" / CHAPTER / "3").exists()


def test_first_version_must_be_one_and_no_gaps(client: TestClient) -> None:
    response = upload(client, golden_zip(2))
    assert response.status_code == 409 and response.json()["code"] == "conflict"
    assert not (client.app.state.settings.data_dir / "packs" / CHAPTER).exists()


def test_admin_token_is_required(client: TestClient, openapi) -> None:
    for headers in ({}, {"Authorization": "Bearer wrong"}, {"Authorization": "Basic test-admin"}):
        response = upload(client, golden_zip(1), headers)
        openapi.check(response, "/v1/packs", "post")
        assert response.status_code == 401 and response.json()["code"] == "unauthorized"


def test_zip_slip_and_unsafe_entries_are_rejected(client: TestClient, openapi, tmp_path: Path) -> None:
    for evil in ("../evil.txt", "/abs/evil.txt", "media/../../evil.txt", "a\\..\\evil.txt"):
        files = golden_files(1)
        files[evil] = b"x"
        response = upload(client, build_zip(files))
        openapi.check(response, "/v1/packs", "post")
        assert response.status_code == 422, evil
        assert response.json()["code"] == "schema_mismatch"
    assert not (tmp_path / "evil.txt").exists()
    assert not (client.app.state.settings.data_dir / "evil.txt").exists()


def test_symlink_entry_is_rejected(client: TestClient) -> None:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as z:
        for name, data in golden_files(1).items():
            z.writestr(name, data)
        link = zipfile.ZipInfo("media/link.svg")
        link.external_attr = (0o120777 << 16)
        z.writestr(link, "/etc/passwd")
    response = upload(client, buffer.getvalue())
    assert response.status_code == 422 and "symlink" in response.json()["detail"]


def test_file_not_listed_in_manifest_is_rejected(client: TestClient) -> None:
    files = golden_files(1)
    files["extra.txt"] = b"not in manifest"
    response = upload(client, build_zip(files))
    assert response.status_code == 422 and response.json()["code"] == "schema_mismatch"
    assert any("not listed" in e["message"] for e in response.json()["errors"])


def test_not_a_zip_and_empty_body(client: TestClient, openapi) -> None:
    for body in (b"this is not a zip", b""):
        response = upload(client, body)
        openapi.check(response, "/v1/packs", "post")
        assert response.status_code == 422 and response.json()["code"] == "validation_failed"


def test_oversize_is_413_with_and_without_content_length(tmp_path: Path, openapi) -> None:
    small = make_settings(tmp_path, max_pack_mb=1)
    with TestClient(create_app(small)) as client:
        big = b"0" * (1024 * 1024 + 10)
        declared = upload(client, big)
        openapi.check(declared, "/v1/packs", "post")
        assert declared.status_code == 413 and declared.json()["code"] == "payload_too_large"

        def chunks():
            for _ in range(3):
                yield b"1" * (512 * 1024)

        streamed = client.post("/v1/packs", content=chunks(), headers=ADMIN)
        assert streamed.status_code == 413
        assert upload(client, golden_zip(1)).status_code == 201  # real packs are far below 1 MB


def test_non_strict_mode_still_checks_hashes(tmp_path: Path) -> None:
    relaxed = replace(make_settings(tmp_path), strict=False)
    with TestClient(create_app(relaxed)) as client:
        assert upload(client, golden_zip(1)).status_code == 201
        bad = upload(client, (FIXTURES / "invalid-hash-mismatch.zip").read_bytes())
        assert bad.status_code == 422 and bad.json()["code"] == "hash_mismatch"


def test_storage_survives_a_restart(settings, tmp_path: Path) -> None:
    with TestClient(create_app(settings)) as client:
        assert upload(client, golden_zip(1)).status_code == 201
    with TestClient(create_app(settings)) as restarted:
        assert upload(restarted, golden_zip(1)).status_code == 200
        assert upload(restarted, golden_zip(2)).status_code == 201


def test_one_pack_published_to_a_second_class_takes_its_next_version(loaded: TestClient) -> None:
    other = "Q2W3E4"
    body = {"name": "Class 10 B", "subject": "Science", "grade": 10, "language": "hi"}
    assert loaded.put(f"/v1/classes/{other}", json=body, headers=ADMIN).status_code == 200
    url = f"/v1/classes/{other}/packs?renumber=true"
    # Golden v2 says version 2; this class has nothing yet, so it is stored as 1, and again is the same one.
    first = loaded.post(url, content=golden_zip(2), headers=ADMIN)
    assert (first.status_code, first.json()["version"]) == (201, 1)
    again = loaded.post(url, content=golden_zip(2), headers=ADMIN)
    assert (again.status_code, again.json()["version"]) == (200, 1)
    index = loaded.put(f"/v1/classes/{other}/chapters/{CHAPTER}", json={"version": 1, "announce": True}, headers=ADMIN).json()
    assert index["chapters"][0]["announce"] is True
    # The chapter keeps its place in the textbook when a later assignment leaves it out.
    kept = loaded.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN).json()["chapters"][0]
    assert (kept["textbookId"], kept["number"]) == ("science-10", 1)


def test_the_cover_is_in_the_class_index_and_stays_when_left_out(loaded: TestClient) -> None:
    url = f"/v1/classes/{CODE}/chapters/{CHAPTER}"
    given = loaded.put(url, json={"version": 1, "cover": "science/atom/1"}, headers=ADMIN).json()["chapters"][0]
    assert given["cover"] == "science/atom/1"
    assert loaded.put(url, json={"version": 1}, headers=ADMIN).json()["chapters"][0]["cover"] == "science/atom/1"
    assert loaded.put(url, json={"version": 1, "cover": "<svg>"}, headers=ADMIN).status_code == 422
