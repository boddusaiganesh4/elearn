"""A pack that may not be passed on (licence redistributable false) is only served to members of its class."""
from __future__ import annotations

import hashlib
import hmac
import json
import time

from conftest import ADMIN, CHAPTER, build_zip, golden_files
from fastapi.testclient import TestClient

CLASS_BODY = {"name": "Class 7 Science", "subject": "Science", "grade": 7, "language": "hi"}


def token(code: str, lifetime: int = 3600, secret: str = "dev-download-secret") -> dict[str, str]:
    signed = f"v1.{code}.{int(time.time()) + lifetime}"
    return {"Authorization": f"Bearer {signed}.{hmac.new(secret.encode(), signed.encode(), hashlib.sha256).hexdigest()}"}


def restricted_zip() -> bytes:
    files = golden_files(3)
    manifest = json.loads(files["manifest.json"])
    manifest["license"]["redistributable"] = False  # neither change is part of contentHash
    manifest["version"] = 1
    files["manifest.json"] = json.dumps(manifest, ensure_ascii=False).encode("utf-8")
    return build_zip(files)


def publish(client: TestClient, code: str) -> str:
    assert client.put(f"/v1/classes/{code}", json=CLASS_BODY, headers=ADMIN).status_code == 200
    stored = client.post(f"/v1/classes/{code}/packs", content=restricted_zip(), headers=ADMIN)
    assert stored.status_code == 201, stored.text
    return stored.json()["manifestUrl"].rsplit("/", 1)[0]


def test_files_need_a_token_of_the_same_class(client: TestClient) -> None:
    base = publish(client, "AAAAA1")
    assert client.get(f"{base}/manifest.json").status_code == 200
    for path in ("content.json", "media/page-001.jpg"):
        assert client.get(f"{base}/{path}").status_code == 401
        assert client.head(f"{base}/{path}").status_code == 401
        allowed = client.get(f"{base}/{path}", headers=token("AAAAA1"))
        assert allowed.status_code == 200 and allowed.headers["cache-control"].startswith("private")
    for wrong in (token("BBBBB2"), token("AAAAA1", lifetime=-5), token("AAAAA1", secret="guess"), ADMIN):
        assert client.get(f"{base}/content.json", headers=wrong).status_code == 401


def test_a_shared_v1_pack_needs_a_class_that_lists_it(client: TestClient) -> None:
    assert client.post("/v1/packs", content=restricted_zip(), headers=ADMIN).status_code == 201
    for code in ("AAAAA1", "BBBBB2"):
        assert client.put(f"/v1/classes/{code}", json=CLASS_BODY, headers=ADMIN).status_code == 200
    assert client.put(f"/v1/classes/AAAAA1/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN).status_code == 200
    path = f"/packs/{CHAPTER}/1/content.json"
    assert client.get(path, headers=token("AAAAA1")).status_code == 200
    assert client.get(path, headers=token("BBBBB2")).status_code == 401
