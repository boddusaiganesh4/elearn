"""Problem (RFC 9457) helpers. Every non-2xx body uses this shape and the code enum from Ref 03."""
from typing import Any

PROBLEM_TYPES = {
    "validation_failed": ("Validation failed", 422),
    "not_found": ("Not found", 404),
    "conflict": ("Conflict", 409),
    "quota_exhausted": ("Quota exhausted", 429),
    "upstream_unavailable": ("Upstream unavailable", 503),
    "unsupported_media": ("Unsupported media type", 415),
    "payload_too_large": ("Payload too large", 413),
    "hash_mismatch": ("Hash mismatch", 422),
    "schema_mismatch": ("Schema mismatch", 422),
    "internal_error": ("Internal error", 500),
    "unauthorized": ("Unauthorized", 401),
    "forbidden": ("Forbidden", 403),
}


class ProblemError(Exception):
    def __init__(self, code: str, detail: str, status: int | None = None, errors: list[dict] | None = None,
                 retry_after: int | None = None):
        super().__init__(detail)
        self.code = code
        self.status = status or PROBLEM_TYPES[code][1]
        self.detail = detail
        self.errors = errors
        self.retry_after = retry_after


def problem_body(code: str, detail: str, status: int | None = None, errors: list[dict] | None = None,
                 retry_after: int | None = None, instance: str | None = None) -> dict[str, Any]:
    title, default_status = PROBLEM_TYPES[code]
    body: dict[str, Any] = {
        "type": f"urn:alp:problem:{code.replace('_', '-')}", "title": title,
        "status": status or default_status, "detail": detail, "code": code,
    }
    if instance:
        body["instance"] = instance
    if errors:
        body["errors"] = errors
    if retry_after is not None:
        body["retryAfterSeconds"] = retry_after
    return body
