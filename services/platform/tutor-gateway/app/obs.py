"""JSON-line logging and the request-id middleware (ts, level, service, requestId, msg)."""
from __future__ import annotations

import json
import logging
import re
import sys
import time
import uuid
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from . import metrics
from .errors import problem_response

SERVICE = "tutor-gateway"
request_id_var: ContextVar[str] = ContextVar("request_id", default="-")
SAFE_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
_logger = logging.getLogger("alp")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line: dict[str, Any] = {
            "ts": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z",
            "level": record.levelname.lower(), "service": SERVICE,
            "requestId": request_id_var.get(), "msg": record.getMessage(),
        }
        line.update(getattr(record, "fields", {}))
        return json.dumps(line, ensure_ascii=False)


def setup_logging() -> None:
    if _logger.handlers:
        return
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    _logger.addHandler(handler)
    _logger.setLevel(logging.INFO)
    _logger.propagate = False


def log(level: int, msg: str, **fields: Any) -> None:
    _logger.log(level, msg, extra={"fields": fields})


class RequestContextMiddleware:
    """Accepts or creates X-Request-Id, echoes it, logs one access line, and turns crashes into a 500 problem."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        incoming = dict(scope["headers"]).get(b"x-request-id", b"").decode("latin-1")
        rid = incoming if SAFE_REQUEST_ID.match(incoming) else uuid.uuid4().hex
        token = request_id_var.set(rid)
        state = {"started": False, "status": 0}

        async def send_with_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                state["started"], state["status"] = True, message["status"]
                headers = MutableHeaders(scope=message)
                headers["X-Request-Id"] = rid
                if "x-content-type-options" not in headers:
                    headers["X-Content-Type-Options"] = "nosniff"
            await send(message)

        began = time.perf_counter()
        try:
            await self.app(scope, receive, send_with_id)
        except Exception as exc:  # noqa: BLE001 - last line of defence, never leak a traceback to clients
            log(logging.ERROR, "unhandled error", error=type(exc).__name__)
            if not state["started"]:
                await problem_response(500, "internal_error", "Something went wrong on the server.",
                                       instance=scope["path"])(scope, receive, send_with_id)
        finally:
            metrics.observe(scope["method"], metrics.route_of(scope), state["status"], time.perf_counter() - began)
            log(logging.INFO, "request", method=scope["method"], path=scope["path"], status=state["status"],
                ms=round((time.perf_counter() - began) * 1000, 1))
            request_id_var.reset(token)
