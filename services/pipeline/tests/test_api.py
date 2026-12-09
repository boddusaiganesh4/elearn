"""Contract tests: every response validates against pipeline.yaml / the JSON Schemas; every error is a Problem."""
import io
import json
import zipfile

import pytest

from app.util.contracts import errors_for
from tests.conftest import (
    SAMPLE_PDF,
    approve,
    assert_problem,
    build_request,
    contract_errors,
    draft_request,
    make_draft,
    make_pdf,
    response_errors,
    running,
    upload,
    wait_job,
)


def test_health_and_quota_match_contract(client):
    health = client.get("/v1/health")
    assert health.status_code == 200 and response_errors("/v1/health", "get", 200, "application/json", health.json()) == []
    quota = client.get("/v1/quota")
    assert response_errors("/v1/quota", "get", 200, "application/json", quota.json()) == []
    assert quota.json()["estimatedDailyLimit"] == 400


def test_request_id_is_echoed_and_generated(client):
    assert client.get("/v1/health", headers={"X-Request-Id": "abc-123"}).headers["x-request-id"] == "abc-123"
    assert client.get("/v1/health").headers["x-request-id"]


def test_source_upload_matches_contract(client):
    r = client.post("/v1/sources", files={"file": ("c.pdf", SAMPLE_PDF.read_bytes(), "application/pdf")})
    assert r.status_code == 201
    assert response_errors("/v1/sources", "post", 201, "application/json", r.json()) == []
    assert r.json()["pages"] == 1 and r.json()["needsOcr"] is False


def test_plain_text_and_scan_sources(client):
    text = b"# Plants\n\nPlants make food.\n\n## Leaves\n\nLeaves are green."
    src = upload(client, text, "notes.txt", "text/plain")
    assert src["pages"] == 1 and src["needsOcr"] is False
    pix_png = b"\x89PNG\r\n\x1a\n" + b"0" * 20
    scan = upload(client, pix_png, "scan.png", "image/png")
    assert scan["needsOcr"] is True


def test_pdf_without_text_layer_needs_ocr(client):
    assert upload(client, make_pdf([[]]))["needsOcr"] is True


def test_negative_upload_cases(tmp_path):
    with running(tmp_path / "d", MAX_UPLOAD_MB=1) as c:
        big = b"%PDF-1.4\n" + b"0" * (2 * 1024 * 1024)
        assert_problem(c.post("/v1/sources", files={"file": ("big.pdf", big, "application/pdf")}), 413, "payload_too_large")
        assert_problem(c.post("/v1/sources", files={"file": ("a.exe", b"MZ\x90\x00", "application/octet-stream")}), 415, "unsupported_media")
        assert_problem(c.post("/v1/sources", files={"file": ("broken.pdf", b"%PDF-1.4 not really", "application/pdf")}), 415, "unsupported_media")
        assert_problem(c.post("/v1/sources", files={"file": ("e.txt", b"", "text/plain")}), 415, "unsupported_media")
        assert_problem(c.post("/v1/sources"), 422, "validation_failed")


def test_declared_oversize_body_is_rejected_early(tmp_path):
    with running(tmp_path / "d", MAX_UPLOAD_MB=1) as c:
        body = b"x" * (3 * 1024 * 1024)
        r = c.post("/v1/sources", content=body, headers={"content-type": "multipart/form-data; boundary=zz"})
        assert_problem(r, 413, "payload_too_large")


def test_unknown_resources_are_problems(client):
    assert_problem(client.get("/v1/jobs/nope"), 404, "not_found")
    assert_problem(client.post("/v1/jobs/nope/cancel"), 404, "not_found")
    assert_problem(client.get("/v1/drafts/nope"), 404, "not_found")
    assert_problem(client.get("/v1/jobs/nope/artifact"), 404, "not_found")
    assert_problem(client.get("/v1/drafts/..%2Fjobs.sqlite3"), 404, "not_found")
    assert_problem(client.get("/v1/nothing-here"), 404, "not_found")


def test_job_request_validation_problems(client):
    assert_problem(client.post("/v1/jobs", content=b"not json"), 422, "validation_failed")
    assert_problem(client.post("/v1/jobs", json={"kind": "other"}), 422, "validation_failed")
    bad = client.post("/v1/jobs", json={"kind": "draft", "idempotencyKey": "short", "chapterId": "Bad Id", "sourceId": "x", "targetLanguage": "xx"})
    body = assert_problem(bad, 422, "validation_failed")
    assert {e["path"] for e in body["errors"]} >= {"idempotencyKey", "chapterId", "targetLanguage"}
    assert_problem(client.post("/v1/jobs", json=draft_request("missing-source")), 404, "not_found")


def test_unhandled_exception_returns_500_problem_without_stack(client, monkeypatch):
    def boom(*_a, **_k):
        raise RuntimeError("secret internal detail")
    monkeypatch.setattr(client.app_ref.state.store, "get", boom)
    r = client.get("/v1/jobs/anything")
    body = assert_problem(r, 500, "internal_error")
    assert "secret" not in json.dumps(body) and "Traceback" not in json.dumps(body)
    assert r.headers["x-request-id"]


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    """One full run: sample PDF -> draft -> approve -> build. Shared by the contract tests below."""
    with running(tmp_path_factory.mktemp("built") / "d") as c:
        draft = make_draft(c)
        approved = approve(draft)
        created = c.post("/v1/jobs", json=build_request(approved))
        assert created.status_code == 202, created.text
        done = wait_job(c, created.json()["jobId"])
        zipped = c.get(f"/v1/jobs/{done['jobId']}/artifact")
        yield {"client": c, "draft": draft, "approved": approved, "created": created.json(), "done": done, "zip": zipped}


def test_draft_and_job_responses_match_contract(built):
    draft, created, done = built["draft"], built["created"], built["done"]
    assert errors_for("draft.schema.json", draft) == []
    assert contract_errors("openapi/pipeline.yaml#/paths/~1v1~1drafts~1%7BdraftId%7D/get/responses/200/content/application~1json/schema", draft) == []
    for job in (created, done):
        assert contract_errors("openapi/pipeline.yaml#/components/schemas/Job", job) == []
    assert done["status"] == "succeeded" and done["stage"] == "done" and done["percent"] == 100
    assert done["result"]["artifactUrl"] == f"/v1/jobs/{done['jobId']}/artifact" and done["result"]["clientBytes"] > 0
    assert draft["revision"] == 1 and draft["review"]["status"] == "draft"


def test_artifact_download_is_a_zip_with_exact_paths(built):
    r = built["zip"]
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    names = zipfile.ZipFile(io.BytesIO(r.content)).namelist()
    assert names[0] == "manifest.json" and "content.json" in names and "embeddings.json" in names and "audio.json" in names
    assert all(not n.startswith("/") and ".." not in n for n in names)
    assert len([n for n in names if n.endswith(".opus")]) == 2 * 7


def test_artifact_conflict_for_unfinished_and_draft_jobs(built, tmp_path):
    c = built["client"]
    draft_job = c.post("/v1/jobs", json=draft_request(upload(c, SAMPLE_PDF.read_bytes())["sourceId"], key="draft-key-0001")).json()
    assert_problem(c.get(f"/v1/jobs/{draft_job['jobId']}/artifact"), 409, "conflict")


def test_build_rejects_unapproved_draft_and_missing_version(built):
    c, draft = built["client"], built["draft"]
    body = assert_problem(c.post("/v1/jobs", json=build_request(draft, key="build-unapproved")), 422, "validation_failed")
    assert body["errors"][0]["path"] == "draft/review/status"
    body = assert_problem(c.post("/v1/jobs", json={k: v for k, v in build_request(built["approved"], key="build-nover").items() if k != "version"}), 422, "validation_failed")
    assert body["errors"][0]["path"] == "version"


def test_build_rejects_invalid_drafts(built):
    c = built["client"]
    broken = json.loads(json.dumps(built["approved"]))
    broken["study"]["quiz"][0]["paragraphIds"] = ["p999"]
    assert_problem(c.post("/v1/jobs", json=build_request(broken, key="build-badcite")), 422, "validation_failed")
    broken2 = json.loads(json.dumps(built["approved"]))
    del broken2["content"]["title"]
    assert_problem(c.post("/v1/jobs", json=build_request(broken2, key="build-schema")), 422, "validation_failed")


def test_idempotency_same_key_same_job(built):
    c = built["client"]
    again = c.post("/v1/jobs", json=build_request(built["approved"]))
    assert again.status_code == 200 and again.json()["jobId"] == built["created"]["jobId"]
    assert contract_errors("openapi/pipeline.yaml#/components/schemas/Job", again.json()) == []


def test_cancel_returns_job_and_finished_jobs_stay_finished(built):
    c = built["client"]
    r = c.post(f"/v1/jobs/{built['done']['jobId']}/cancel")
    assert r.status_code == 200 and r.json()["status"] == "succeeded"
    assert contract_errors("openapi/pipeline.yaml#/components/schemas/Job", r.json()) == []
