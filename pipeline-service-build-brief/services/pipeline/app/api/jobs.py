import tempfile
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import TypeAdapter, ValidationError

from app.errors import ProblemError
from app.jobs.store import read_json
from app.models import BuildJobRequest, DraftJobRequest, pydantic_errors
from app.stages.package import media_missing, run_validator, write_pack
from app.util.contracts import errors_for

router = APIRouter()
_REQUESTS = {"draft": TypeAdapter(DraftJobRequest), "build": TypeAdapter(BuildJobRequest)}


def _precheck_build(store, req: dict) -> None:
    """Refuse a build that can never succeed: not approved, no version, invalid draft, or missing media."""
    draft = req["draft"]
    problems = errors_for("draft.schema.json", draft)
    if problems:
        raise ProblemError("validation_failed", "draft does not match draft.schema.json", errors=problems[:20])
    if draft["review"].get("status") != "approved":
        raise ProblemError("validation_failed", "draft.review.status must be approved before a build",
                           errors=[{"path": "draft/review/status", "message": "must be approved"}])
    if req.get("version") is None:
        raise ProblemError("validation_failed", "version is required for a build job",
                           errors=[{"path": "version", "message": "required"}])
    missing = media_missing(draft, store.draft_media_dir(draft["draftId"]))
    if missing:
        raise ProblemError("validation_failed", "figure media for this draft is not available", errors=missing)
    with tempfile.TemporaryDirectory() as tmp:
        write_pack(Path(tmp), draft, req["license"], req["version"], ["dry-run"], store.draft_media_dir(draft["draftId"]))
        ok, lines = run_validator(Path(tmp))
    if not ok:
        errors = [{"path": "draft", "message": ln[:300]} for ln in lines if ln.startswith("ERROR")][:20]
        raise ProblemError("validation_failed", "the draft would not produce a valid pack (tools/validate_pack.py --strict)", errors=errors)


@router.post("/v1/jobs")
async def create_job(request: Request) -> JSONResponse:
    store = request.app.state.store
    try:
        body = await request.json()
    except ValueError as exc:
        raise ProblemError("validation_failed", "request body must be JSON") from exc
    kind = body.get("kind") if isinstance(body, dict) else None
    if kind not in _REQUESTS:
        raise ProblemError("validation_failed", "kind must be draft or build", errors=[{"path": "kind", "message": "must be draft or build"}])
    try:
        parsed = _REQUESTS[kind].validate_python(body)
    except ValidationError as exc:
        raise ProblemError("validation_failed", "request body violates the contract", errors=pydantic_errors(exc)[:20]) from exc
    existing = store.by_key(parsed.idempotency_key)
    if existing:
        return JSONResponse(store.to_api(existing), status_code=200)
    payload = parsed.model_dump(by_alias=True, exclude_none=True)
    if kind == "draft":
        if not store.safe_id(parsed.source_id) or read_json(store.source_dir(parsed.source_id) / "meta.json") is None:
            raise ProblemError("not_found", f"source {parsed.source_id} does not exist")
    else:
        payload["draft"] = body["draft"]
        _precheck_build(store, payload)
    job, created = store.create_job(kind, parsed.idempotency_key, payload)
    request.app.state.runner.wake()
    return JSONResponse(store.to_api(job), status_code=202 if created else 200)


def _job_or_404(request: Request, job_id: str) -> dict:
    job = request.app.state.store.get(job_id)
    if job is None:
        raise ProblemError("not_found", f"job {job_id} does not exist")
    return job


@router.get("/v1/jobs/{job_id}")
def get_job(job_id: str, request: Request) -> dict:
    return request.app.state.store.to_api(_job_or_404(request, job_id))


@router.post("/v1/jobs/{job_id}/cancel")
def cancel_job(job_id: str, request: Request) -> dict:
    store = request.app.state.store
    _job_or_404(request, job_id)
    return store.to_api(store.request_cancel(job_id))


@router.get("/v1/jobs/{job_id}/artifact")
def artifact(job_id: str, request: Request) -> FileResponse:
    job = _job_or_404(request, job_id)
    path = request.app.state.store.artifact_path(job_id)
    if job["kind"] != "build" or job["status"] != "succeeded" or not path.is_file():
        raise ProblemError("conflict", f"job {job_id} has no finished pack (status: {job['status']})")
    return FileResponse(path, media_type="application/zip", filename=f"pack-{job_id}.zip")
