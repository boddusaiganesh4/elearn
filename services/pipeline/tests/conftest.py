import contextlib
import json
import os
import tempfile
import textwrap
import time
from pathlib import Path
from urllib.parse import quote

import pymupdf
import pytest
import yaml
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012

os.environ.setdefault("DATA_DIR", tempfile.mkdtemp(prefix="alp-pipeline-import-"))
os.environ["LLM_PROVIDER"] = "fake"
# No offline voice models in tests, whatever this machine has downloaded.
os.environ["VOICES_DIR"] = tempfile.mkdtemp(prefix="alp-pipeline-voices-")

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.util.contracts import repo_root  # noqa: E402

ROOT = repo_root()
SAMPLE_PDF = ROOT / "contracts" / "fixtures" / "sample-chapter.pdf"
CHAPTER = "how-plants-make-food"
HI_PHOTO = "प्रकाश संश्लेषण"
ENV_KEYS = ("FAKE_QUOTA_AFTER", "MAX_UPLOAD_MB", "LLM_PROVIDER", "DAILY_REQUEST_BUDGET")


def make_settings(data_dir: Path, **env) -> Settings:
    for key in ENV_KEYS:
        os.environ.pop(key, None)
    os.environ["DATA_DIR"] = str(data_dir)
    os.environ["LLM_PROVIDER"] = "fake"
    os.environ.update({k: str(v) for k, v in env.items()})
    return Settings.from_env(load_dotenv=False)


@contextlib.contextmanager
def running(data_dir: Path, provider=None, **env):
    app = create_app(make_settings(data_dir, **env), provider=provider)
    with TestClient(app) as client:
        client.app_ref = app
        yield client


@pytest.fixture
def client(tmp_path):
    with running(tmp_path / "data") as c:
        yield c


def wait_job(client, job_id: str, until=("succeeded", "failed", "cancelled"), timeout: float = 120) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        job = client.get(f"/v1/jobs/{job_id}").json()
        if job["status"] in until:
            return job
        time.sleep(0.05)
    raise AssertionError(f"job {job_id} did not reach {until}: {job}")


def upload(client, data: bytes, name="chapter.pdf", ctype="application/pdf") -> dict:
    r = client.post("/v1/sources", files={"file": (name, data, ctype)})
    assert r.status_code == 201, r.text
    return r.json()


def draft_request(source_id: str, key="draft-key-0001", chapter=CHAPTER, locked=True, **extra) -> dict:
    body = {"kind": "draft", "idempotencyKey": key, "chapterId": chapter, "sourceId": source_id, "targetLanguage": "hi"}
    if locked:
        body["lockedTerms"] = [{"en": "photosynthesis", "localized": HI_PHOTO}]
    return body | extra


def make_draft(client, pdf: bytes | None = None, key="draft-key-0001", **kw) -> dict:
    source = upload(client, pdf if pdf is not None else SAMPLE_PDF.read_bytes())
    job = client.post("/v1/jobs", json=draft_request(source["sourceId"], key=key, **kw)).json()
    done = wait_job(client, job["jobId"])
    assert done["status"] == "succeeded", done
    return client.get(f"/v1/drafts/{done['result']['draftId']}").json()


def approve(draft: dict, by="Mrs Lakshmi") -> dict:
    out = json.loads(json.dumps(draft))
    out["review"] = {"status": "approved", "approvedBy": by, "approvedAt": "2026-12-06T10:30:00Z"}
    for flag in out["flags"]:
        flag["resolved"] = True
    return out


def build_request(draft: dict, key="build-key-0001", version=1, **extra) -> dict:
    return {"kind": "build", "idempotencyKey": key, "version": version, "draft": draft,
            "license": {"name": "CC BY 4.0", "redistributable": True}} | extra


def make_pdf(pages: list[list[tuple[str, float]]], images: dict[int, tuple[float, float, float, float]] | None = None) -> bytes:
    """pages: per page a list of (paragraph text, font size). images: page index -> rect to place a picture."""
    doc = pymupdf.open()
    pix = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 120, 90), False)
    pix.clear_with(180)
    png = pix.tobytes("png")
    for n, paragraphs in enumerate(pages):
        page = doc.new_page()
        y = 60.0
        for text, size in paragraphs:
            for line in textwrap.wrap(text, 70 if size <= 12 else 40):
                page.insert_text((56, y), line, fontsize=size)
                y += size + 5
            y += 14
        if images and n in images:
            page.insert_image(pymupdf.Rect(*images[n]), stream=png)
    data = doc.tobytes()
    doc.close()
    return data


_REGISTRY = None
_SPEC = yaml.safe_load((ROOT / "contracts" / "openapi" / "pipeline.yaml").read_text(encoding="utf-8"))


def _registry() -> Registry:
    global _REGISTRY
    if _REGISTRY is None:
        res = [("openapi/pipeline.yaml", Resource.from_contents(_SPEC, default_specification=DRAFT202012))]
        for p in (ROOT / "contracts" / "schemas").glob("*.schema.json"):
            res.append((f"schemas/{p.name}", Resource.from_contents(json.loads(p.read_text(encoding="utf-8")), default_specification=DRAFT202012)))
        _REGISTRY = Registry().with_resources(res)
    return _REGISTRY


def contract_errors(ref: str, instance) -> list[str]:
    v = Draft202012Validator({"$ref": ref}, registry=_registry(), format_checker=Draft202012Validator.FORMAT_CHECKER)
    return [e.message[:200] for e in v.iter_errors(instance)]


def response_errors(path: str, method: str, status: int, ctype: str, body) -> list[str]:
    pointer = f"paths/{path}/{method}/responses/{status}/content/{ctype}/schema".replace("~", "~0").replace("/", "~1")
    # re-join with real separators: only the path and content type segments are escaped
    pointer = "/".join(["paths", path.replace("/", "~1"), method, "responses", str(status), "content", ctype.replace("/", "~1"), "schema"])
    return contract_errors("openapi/pipeline.yaml#/" + quote(pointer, safe="/~"), body)


def assert_problem(response, status: int, code: str) -> dict:
    assert response.status_code == status, response.text
    assert response.headers["content-type"].startswith("application/problem+json")
    body = response.json()
    assert contract_errors("schemas/common.schema.json#/$defs/Problem", body) == []
    assert body["code"] == code
    return body
