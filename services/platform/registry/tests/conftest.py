from __future__ import annotations

import hashlib
import io
import json
import sys
import zipfile
from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent))
from openapi_check import ROOT, OpenApi  # noqa: E402

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402

FIXTURES = ROOT / "contracts" / "fixtures"
ADMIN = {"Authorization": "Bearer test-admin"}
SERVICE = {"X-Service-Token": "test-service"}
CHAPTER = "how-plants-make-food"
CODE = "K7M2QX"


def make_settings(tmp_path: Path, **overrides: object) -> Settings:
    base = Settings(port=8103, data_dir=tmp_path / "data", cors_origins=["http://localhost:5105"],
                    admin_token="test-admin", service_token="test-service", strict=True, max_pack_mb=100, repo_root=ROOT)
    return replace(base, **overrides)


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return make_settings(tmp_path)


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    with TestClient(create_app(settings)) as c:
        yield c


@pytest.fixture(scope="session")
def openapi() -> OpenApi:
    return OpenApi("registry.yaml")


def golden_zip(version: int) -> bytes:
    return (FIXTURES / f"golden-pack-v{version}.zip").read_bytes()


def golden_files(version: int) -> dict[str, bytes]:
    root = FIXTURES / f"golden-pack-v{version}"
    return {p.relative_to(root).as_posix(): p.read_bytes() for p in sorted(root.rglob("*")) if p.is_file()}


def build_zip(files: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return buffer.getvalue()


def valid_variant(version: int, edit: str) -> bytes:
    """A valid pack of the golden chapter whose content.json differs (hashes and manifest recomputed)."""
    files = golden_files(version)
    content = json.loads(files["content.json"])
    content["paragraphs"][1]["sentences"][0]["standard"] += edit
    files["content.json"] = json.dumps(content, ensure_ascii=False, indent=2).encode("utf-8")
    manifest = json.loads(files["manifest.json"])
    for entry in manifest["files"]:
        if entry["path"] == "content.json":
            entry["sha256"] = hashlib.sha256(files["content.json"]).hexdigest()
            entry["bytes"] = len(files["content.json"])
    digest = hashlib.sha256()
    for entry in sorted(manifest["files"], key=lambda f: f["path"]):
        digest.update(f"{entry['path']}\n{entry['sha256']}\n".encode())
    manifest["contentHash"] = digest.hexdigest()
    files["manifest.json"] = json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8")
    return build_zip(files)


@pytest.fixture
def loaded(client: TestClient) -> TestClient:
    """A registry holding golden v1 and v2, and a class that sees v1."""
    assert client.post("/v1/packs", content=golden_zip(1), headers=ADMIN).status_code == 201
    assert client.post("/v1/packs", content=golden_zip(2), headers=ADMIN).status_code == 201
    body = {"name": "Class 10 Science (Hindi medium)", "subject": "Science", "grade": 10, "language": "hi",
            "teacherName": "Mrs. Lakshmi", "section": "A",
            "textbooks": [{"id": "science-10", "title": "Science, Class 10",
                           "chapters": [{"number": 1, "title": "How plants make food"}]}]}
    assert client.put(f"/v1/classes/{CODE}", json=body, headers=ADMIN).status_code == 200
    assert client.put(f"/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 1, "textbookId": "science-10", "number": 1},
                      headers=ADMIN).status_code == 200
    return client
