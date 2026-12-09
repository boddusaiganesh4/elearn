"""RFC 9457 problem responses. Every non-2xx body uses the Problem schema from common.schema.json."""
from __future__ import annotations

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

PROBLEM_MEDIA_TYPE = "application/problem+json"
TITLES = {
    "validation_failed": "Request is not valid",
    "not_found": "Not found",
    "unauthorized": "Missing or wrong credentials",
    "conflict": "Conflict with stored state",
    "payload_too_large": "Payload too large",
    "hash_mismatch": "Pack hash does not match",
    "schema_mismatch": "Pack failed validation",
    "internal_error": "Internal error",
}
STATUS_CODES = {400: "validation_failed", 401: "unauthorized", 404: "not_found", 405: "validation_failed",
                409: "conflict", 413: "payload_too_large", 422: "validation_failed"}


class ProblemError(Exception):
    def __init__(self, status: int, code: str, detail: str | None = None, *,
                 errors: list[dict[str, str]] | None = None, headers: dict[str, str] | None = None) -> None:
        super().__init__(detail or code)
        self.status, self.code, self.detail = status, code, detail
        self.errors, self.headers = errors, headers or {}


def problem_response(status: int, code: str, detail: str | None = None, *, instance: str | None = None,
                     errors: list[dict[str, str]] | None = None,
                     headers: dict[str, str] | None = None) -> JSONResponse:
    body: dict[str, Any] = {"type": f"urn:alp:problem:{code.replace('_', '-')}",
                            "title": TITLES.get(code, "Error"), "status": status, "code": code}
    if detail:
        body["detail"] = detail
    if instance:
        body["instance"] = instance
    if errors:
        body["errors"] = errors
    return JSONResponse(body, status_code=status, media_type=PROBLEM_MEDIA_TYPE, headers=headers)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ProblemError)
    async def _problem(request: Request, exc: ProblemError) -> JSONResponse:
        return problem_response(exc.status, exc.code, exc.detail, instance=request.url.path,
                                errors=exc.errors, headers=exc.headers)

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        fallback = "internal_error" if exc.status_code >= 500 else "validation_failed"
        code = STATUS_CODES.get(exc.status_code, fallback)
        return problem_response(exc.status_code, code, str(exc.detail), instance=request.url.path,
                                headers=getattr(exc, "headers", None))

    @app.exception_handler(RequestValidationError)
    async def _invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{"path": ".".join(str(p) for p in e["loc"]), "message": str(e["msg"])} for e in exc.errors()]
        return problem_response(422, "validation_failed", "The request does not match the contract.",
                                instance=request.url.path, errors=errors[:20])
