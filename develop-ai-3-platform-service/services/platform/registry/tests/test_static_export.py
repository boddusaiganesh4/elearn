"""export_static.py output, served by python -m http.server, must install exactly like the live registry."""
from __future__ import annotations

import hashlib
import json
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import pytest
from conftest import ADMIN, CHAPTER, CODE
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import export_static  # noqa: E402


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@contextmanager
def serve_folder(folder: Path) -> Iterator[str]:
    port = free_port()
    proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=folder,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(base + "/_headers", timeout=1).read()
                break
            except OSError:
                time.sleep(0.1)
        yield base
    finally:
        proc.terminate()
        proc.wait(timeout=5)


def fetch(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=5) as response:
        return response.read()


def learner_install(base: str, installed: dict[str, str]) -> dict[str, str]:
    """The learner's fetch sequence: class index, manifest, then only client files whose sha256 changed."""
    index = json.loads(fetch(f"{base}/v1/classes/{CODE}"))
    chapter = index["chapters"][0]
    manifest = json.loads(fetch(base + chapter["manifestUrl"]))
    prefix = chapter["manifestUrl"].rsplit("/", 1)[0]
    downloaded: dict[str, str] = {}
    for entry in manifest["files"]:
        if entry["role"] != "client" or installed.get(entry["path"]) == entry["sha256"]:
            continue
        data = fetch(f"{base}{prefix}/{entry['path']}")
        assert hashlib.sha256(data).hexdigest() == entry["sha256"], entry["path"]
        downloaded[entry["path"]] = entry["sha256"]
    return downloaded


def test_static_export_serves_the_install_sequence(loaded: TestClient, tmp_path: Path) -> None:
    data_dir = loaded.app.state.settings.data_dir
    out = tmp_path / "site"
    counts = export_static.export(data_dir, out)
    assert counts["classes"] == 1 and counts["tooLarge"] == 0
    assert not list(out.rglob("embeddings.json")), "server files must never be exported"
    headers = (out / "_headers").read_text(encoding="utf-8")
    assert "/v1/classes/*" in headers and "no-cache" in headers and "max-age=31536000, immutable" in headers
    assert (out / "v1" / "classes" / CODE).read_bytes() == loaded.get(f"/v1/classes/{CODE}").content

    with serve_folder(out) as base:
        first = learner_install(base, {})
        assert "content.json" in first and "embeddings.json" not in first and len(first) > 10
        with pytest.raises(urllib.error.HTTPError) as missing:
            fetch(f"{base}/packs/{CHAPTER}/1/embeddings.json")
        assert missing.value.code == 404

    loaded.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 2}, headers=ADMIN)
    export_static.export(data_dir, out)
    with serve_folder(out) as base:
        assert sorted(learner_install(base, first)) == ["content.json"]  # delta update: one changed client file
        assert fetch(f"{base}/packs/{CHAPTER}/1/manifest.json")  # old versions stay available
