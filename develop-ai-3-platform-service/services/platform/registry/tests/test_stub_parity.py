"""The real registry and tools/stubs.py registry must answer the fixture requests alike (status and shape)."""
from __future__ import annotations

import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Iterator

import pytest
from conftest import CHAPTER, CODE, SERVICE
from fastapi.testclient import TestClient
from openapi_check import ROOT


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture
def stub_url() -> Iterator[str]:
    port = _free_port()
    proc = subprocess.Popen([sys.executable, str(ROOT / "tools" / "stubs.py"), "registry", "--port", str(port),
                             "--pack-version", "1"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    for _ in range(50):
        try:
            urllib.request.urlopen(base + "/v1/health", timeout=1).read()
            break
        except OSError:
            time.sleep(0.1)
    yield base
    proc.terminate()
    proc.wait(timeout=5)


def stub_get(base: str, path: str, headers: dict[str, str] | None = None) -> tuple[int, str, bytes]:
    request = urllib.request.Request(base + path, headers=headers or {})
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status, response.headers.get_content_type(), response.read()
    except urllib.error.HTTPError as err:
        return err.code, err.headers.get_content_type(), err.read()


def test_real_registry_matches_the_stub(loaded: TestClient, stub_url: str) -> None:
    requests = [
        ("/v1/health", None), (f"/v1/classes/{CODE}", None), ("/v1/classes/ZZZZZZ", None),
        (f"/packs/{CHAPTER}/1/manifest.json", None), (f"/packs/{CHAPTER}/1/content.json", None),
        (f"/packs/{CHAPTER}/1/audio/p002.s01.simple.opus", None), (f"/packs/{CHAPTER}/1/media/leaf-gas-exchange.svg", None),
        (f"/packs/{CHAPTER}/1/embeddings.json", None), (f"/packs/{CHAPTER}/1/nothing.json", None),
        (f"/internal/packs/{CHAPTER}/1/embeddings.json", SERVICE), (f"/internal/packs/{CHAPTER}/1/embeddings.json", None),
    ]
    for path, headers in requests:
        real = loaded.get(path, headers={**(headers or {}), "Accept-Encoding": "identity"})
        status, ctype, body = stub_get(stub_url, path, headers)
        assert real.status_code == status, path
        assert real.headers["content-type"].split(";")[0] == ctype, path
        if "classes" in path and status == 200:
            real_json, stub_json = real.json(), __import__("json").loads(body)
            # the real registry may add optional fields (changelog); it must never lack one the stub has
            assert set(stub_json) <= set(real_json)
            assert set(stub_json["chapters"][0]) <= set(real_json["chapters"][0])
            for key in ("chapterId", "title", "version", "manifestUrl", "clientBytes"):
                assert real_json["chapters"][0][key] == stub_json["chapters"][0][key]
        elif status == 200 and "internal" not in path:
            assert real.content == body, path
        elif status >= 400:
            assert real.json()["code"] == __import__("json").loads(body)["code"], path
