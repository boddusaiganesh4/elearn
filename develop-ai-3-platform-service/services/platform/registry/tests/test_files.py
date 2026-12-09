from __future__ import annotations

import hashlib
import json

from conftest import CHAPTER, FIXTURES, SERVICE, golden_files
from fastapi.testclient import TestClient

BASE = f"/packs/{CHAPTER}/1"


def test_public_file_headers(loaded: TestClient, openapi) -> None:
    for name, ctype in (("content.json", "application/json"), ("audio/p002.s01.standard.opus", "audio/ogg"),
                        ("media/leaf-gas-exchange.svg", "image/svg+xml"), ("manifest.json", "application/json")):
        response = loaded.get(f"{BASE}/{name}", headers={"Accept-Encoding": "identity"})
        assert response.status_code == 200, name
        openapi.check(response, "/packs/{chapterId}/{version}/{filePath}", "get")
        expected = (FIXTURES / "golden-pack-v1" / name).read_bytes()
        assert response.content == expected
        assert response.headers["content-type"].split(";")[0] == ctype
        assert response.headers["etag"] == f'"{hashlib.sha256(expected).hexdigest()}"'
        assert response.headers["cache-control"] == "public, max-age=31536000, immutable"
        assert response.headers["accept-ranges"] == "bytes"
        assert response.headers["x-request-id"]
    svg = loaded.get(f"{BASE}/media/leaf-gas-exchange.svg")
    assert svg.headers["content-security-policy"] == "sandbox"


def test_etag_is_the_manifest_sha256_of_each_file(loaded: TestClient) -> None:
    manifest = json.loads(golden_files(1)["manifest.json"])
    for entry in manifest["files"]:
        if entry["role"] == "client" and not entry["path"].startswith("audio/"):
            response = loaded.head(f"{BASE}/{entry['path']}", headers={"Accept-Encoding": "identity"})
            assert response.headers["etag"] == f'"{entry["sha256"]}"'
            assert int(response.headers["content-length"]) == entry["bytes"]


def test_if_none_match_gives_304(loaded: TestClient) -> None:
    first = loaded.get(f"{BASE}/study.json")
    again = loaded.get(f"{BASE}/study.json", headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304 and again.content == b""
    assert again.headers["etag"] == first.headers["etag"]


def test_json_is_gzipped_but_opus_is_not(loaded: TestClient) -> None:
    packed = loaded.get(f"{BASE}/content.json", headers={"Accept-Encoding": "gzip"})
    assert packed.headers["content-encoding"] == "gzip" and "Accept-Encoding" in packed.headers["vary"]
    assert packed.content == (FIXTURES / "golden-pack-v1" / "content.json").read_bytes()  # client decoded it
    audio = loaded.get(f"{BASE}/audio/p002.s01.standard.opus", headers={"Accept-Encoding": "gzip"})
    assert "content-encoding" not in audio.headers


def test_range_requests_resume_an_interrupted_download(loaded: TestClient) -> None:
    path = f"{BASE}/audio.json"
    full = (FIXTURES / "golden-pack-v1" / "audio.json").read_bytes()
    etag = loaded.head(path).headers["etag"]
    first = loaded.get(path, headers={"Range": "bytes=0-999"})
    assert first.status_code == 206
    assert first.headers["content-range"] == f"bytes 0-999/{len(full)}"
    assert first.headers["content-length"] == "1000" and first.content == full[:1000]
    rest = loaded.get(path, headers={"Range": "bytes=1000-", "If-Range": etag})
    assert rest.status_code == 206 and first.content + rest.content == full
    suffix = loaded.get(path, headers={"Range": "bytes=-10"})
    assert suffix.status_code == 206 and suffix.content == full[-10:]
    stale = loaded.get(path, headers={"Range": "bytes=0-9", "If-Range": '"old"'})
    assert stale.status_code == 200 and stale.content == full
    beyond = loaded.get(path, headers={"Range": f"bytes={len(full) + 5}-"})
    assert beyond.status_code == 416 and beyond.headers["content-type"] == "application/problem+json"
    assert beyond.headers["content-range"] == f"bytes */{len(full)}"
    assert loaded.get(path, headers={"Range": "bytes=abc"}).status_code == 200  # malformed range is ignored


def test_server_role_file_is_404_on_public_route(loaded: TestClient, openapi) -> None:
    response = loaded.get(f"{BASE}/embeddings.json")
    assert response.status_code == 404 and response.json()["code"] == "not_found"
    openapi.check(response, "/packs/{chapterId}/{version}/{filePath}", "get")


def test_internal_route_needs_the_service_token(loaded: TestClient, openapi) -> None:
    url = f"/internal/packs/{CHAPTER}/1/embeddings.json"
    missing = loaded.get(url)
    openapi.check(missing, "/internal/packs/{chapterId}/{version}/{filePath}", "get")
    assert missing.status_code == 401 and missing.json()["code"] == "unauthorized"
    assert loaded.get(url, headers={"X-Service-Token": "wrong"}).status_code == 401
    ok = loaded.get(url, headers=SERVICE)
    assert ok.status_code == 200
    assert ok.content == (FIXTURES / "golden-pack-v1" / "embeddings.json").read_bytes()
    assert loaded.get(f"/internal/packs/{CHAPTER}/1/content.json", headers=SERVICE).status_code == 200
    assert loaded.get(f"/internal/packs/{CHAPTER}/1/nothing.json", headers=SERVICE).status_code == 404


def test_unknown_and_unsafe_paths_are_404(loaded: TestClient) -> None:
    for path in (f"/packs/{CHAPTER}/9/content.json", "/packs/nope/1/content.json", f"/packs/{CHAPTER}/x/content.json",
                 f"/packs/{CHAPTER}/0/content.json", f"{BASE}/missing.json", f"{BASE}/%2e%2e/2/manifest.json",
                 f"{BASE}/audio/%2e%2e/%2e%2e/1/content.json", f"{BASE}/%2fetc/passwd", f"{BASE}/audio//x.opus",
                 f"{BASE}/audio/", "/packs/..%2f/1/manifest.json"):
        response = loaded.get(path)
        assert response.status_code == 404, path
        assert response.headers["content-type"] == "application/problem+json"


def test_versions_are_independent_and_delta_is_two_files(loaded: TestClient) -> None:
    changed = []
    for entry in json.loads(golden_files(1)["manifest.json"])["files"]:
        if entry["role"] == "server":
            continue
        v2 = loaded.get(f"/packs/{CHAPTER}/2/{entry['path']}", headers={"Accept-Encoding": "identity"})
        if hashlib.sha256(v2.content).hexdigest() != entry["sha256"]:
            changed.append(entry["path"])
    assert changed == ["content.json"]  # plus manifest.json, which is not listed in files[]
    assert loaded.get(f"{BASE}/manifest.json").json()["version"] == 1
    assert loaded.get(f"/packs/{CHAPTER}/2/manifest.json").json()["version"] == 2


def test_cors_headers(loaded: TestClient) -> None:
    allowed = loaded.get(f"{BASE}/content.json", headers={"Origin": "http://localhost:5105"})
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:5105"
    exposed = allowed.headers["access-control-expose-headers"].lower()
    for name in ("etag", "content-length", "accept-ranges", "content-range"):
        assert name in exposed
    other = loaded.get(f"{BASE}/content.json", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in other.headers
    preflight = loaded.options(f"{BASE}/content.json", headers={"Origin": "http://localhost:5105",
                                                                "Access-Control-Request-Method": "GET",
                                                                "Access-Control-Request-Headers": "range"})
    assert preflight.status_code == 200


def test_request_id_is_echoed_or_created(loaded: TestClient) -> None:
    assert loaded.get("/v1/health", headers={"X-Request-Id": "abc-123"}).headers["x-request-id"] == "abc-123"
    assert len(loaded.get("/v1/health").headers["x-request-id"]) >= 16
    assert loaded.get("/v1/health", headers={"X-Request-Id": "bad id!"}).headers["x-request-id"] != "bad id!"
