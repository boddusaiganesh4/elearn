"""RFC 9457 problem responses, plus the three errors the model adapter is allowed to raise."""
from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

PROBLEM_MEDIA_TYPE = "application/problem+json"
TITLES = {
    "validation_failed": "Request is not valid",
    "not_found": "Not found",
    "quota_exhausted": "The tutor is busy, try again later",
    "upstream_unavailable": "The tutor is not available right now",
    "payload_too_large": "Payload too large",
    "internal_error": "Internal error",
}
STATUS_CODES = {400: "validation_failed", 404: "not_found", 405: "validation_failed", 413: "payload_too_large",
                422: "validation_failed", 429: "quota_exhausted", 503: "upstream_unavailable"}


class QuotaExhausted(Exception):
    """Daily budget used up, or the model said 429. retry_at is when asking again can work."""

    def __init__(self, retry_at: datetime) -> None:
        super().__init__("quota exhausted")
        self.retry_at = retry_at


class UpstreamUnavailable(Exception):
    """The model or the registry failed (5xx, timeout, network) after retries."""


class InvalidOutput(Exception):
    """Model output still failed validation after one repair attempt."""


class ProblemError(Exception):
    def __init__(self, status: int, code: str, detail: str | None = None, *, errors: list[dict[str, str]] | None = None,
                 retry_after_seconds: int | None = None) -> None:
        super().__init__(detail or code)
        self.status, self.code, self.detail = status, code, detail
        self.errors, self.retry_after_seconds = errors, retry_after_seconds


def problem_response(status: int, code: str, detail: str | None = None, *, instance: str | None = None,
                     errors: list[dict[str, str]] | None = None, retry_after_seconds: int | None = None) -> JSONResponse:
    body: dict[str, Any] = {"type": f"urn:alp:problem:{code.replace('_', '-')}",
                            "title": TITLES.get(code, "Error"), "status": status, "code": code}
    headers: dict[str, str] = {}
    if detail:
        body["detail"] = detail
    if instance:
        body["instance"] = instance
    if errors:
        body["errors"] = errors
    if retry_after_seconds is not None:
        body["retryAfterSeconds"] = retry_after_seconds
        headers["Retry-After"] = str(retry_after_seconds)
    return JSONResponse(body, status_code=status, media_type=PROBLEM_MEDIA_TYPE, headers=headers)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ProblemError)
    async def _problem(request: Request, exc: ProblemError) -> JSONResponse:
        return problem_response(exc.status, exc.code, exc.detail, instance=request.url.path, errors=exc.errors,
                                retry_after_seconds=exc.retry_after_seconds)

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        fallback = "internal_error" if exc.status_code >= 500 else "validation_failed"
        return problem_response(exc.status_code, STATUS_CODES.get(exc.status_code, fallback), str(exc.detail),
                                instance=request.url.path)

    @app.exception_handler(RequestValidationError)
    async def _invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{"path": ".".join(str(p) for p in e["loc"]), "message": str(e["msg"])} for e in exc.errors()]
        return problem_response(422, "validation_failed", "The request does not match the contract.",
                                instance=request.url.path, errors=errors[:20])
