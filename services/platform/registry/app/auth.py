"""Credentials: admin bearer token for writes, X-Service-Token for /internal/... reads."""
from __future__ import annotations

import hashlib
import hmac
import time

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


def download_class(request: Request) -> str | None:
    """The class a download token was made for, or None when there is no valid token.

    The studio makes the token for a signed-in member of the class: "v1.{classCode}.{expires}.{HMAC-SHA256 of the first
    three parts}" with the secret both services hold (DOWNLOAD_TOKEN_SECRET).
    """
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    parts = token.strip().split(".")
    secret = request.app.state.settings.download_secret
    if scheme.lower() != "bearer" or len(parts) != 4 or parts[0] != "v1" or not secret:
        return None
    signed = ".".join(parts[:3]).encode("utf-8")
    if not _same(parts[3], hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).hexdigest()):
        return None
    if not parts[2].isdigit() or int(parts[2]) <= time.time():
        return None
    return parts[1]


def require_service_token(request: Request) -> None:
    if not _same(request.headers.get("x-service-token", ""), request.app.state.settings.service_token):
        raise ProblemError(401, "unauthorized", "Send the X-Service-Token header.")
