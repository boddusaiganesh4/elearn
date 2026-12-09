"""Credentials: admin bearer token for writes, X-Service-Token for /internal/... reads."""
from __future__ import annotations

import hmac

from fastapi import Request

from .errors import ProblemError


def _same(given: str, expected: str) -> bool:
    return bool(expected) and hmac.compare_digest(given.encode("utf-8"), expected.encode("utf-8"))


def require_admin(request: Request) -> None:
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not _same(token.strip(), request.app.state.settings.admin_token):
        raise ProblemError(401, "unauthorized", "Send Authorization: Bearer <registry admin token>.",
                           headers={"WWW-Authenticate": "Bearer"})


def require_service_token(request: Request) -> None:
    if not _same(request.headers.get("x-service-token", ""), request.app.state.settings.service_token):
        raise ProblemError(401, "unauthorized", "Send the X-Service-Token header.")
