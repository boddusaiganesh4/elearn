"""FastAPI app: routers, Problem error handlers, request-id middleware."""
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.base import BaseHTTPMiddleware

from app import metrics
from app.api import drafts, health, jobs, lesson, mindmap, pages, preview, sources, suggest
from app.config import Settings
from app.errors import ProblemError, problem_body
from app.jobs.runner import Runner
from app.jobs.store import Store
from app.llm.adapter import build_provider
from app.util.log import request_id_var, setup_logging

log = logging.getLogger("alp.http")
STATUS_CODES = {404: "not_found", 413: "payload_too_large", 415: "unsupported_media", 401: "unauthorized", 403: "forbidden"}
MULTIPART_OVERHEAD = 1 << 20


def problem_response(code: str, detail: str, status: int | None = None, errors=None, retry_after=None) -> JSONResponse:
    body = problem_body(code, detail, status, errors, retry_after, instance=None)
    headers = {"Retry-After": str(retry_after)} if retry_after is not None else None
    return JSONResponse(body, status_code=body["status"], media_type="application/problem+json", headers=headers)


class RequestContext(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        rid = request.headers.get("x-request-id") or uuid.uuid4().hex
        token = request_id_var.set(rid)
        started = time.perf_counter()
        try:
            limit = request.app.state.settings.max_upload_bytes + MULTIPART_OVERHEAD
            if request.url.path == "/v1/sources" and int(request.headers.get("content-length") or 0) > limit:
                response = problem_response("payload_too_large", "the upload is larger than the allowed size")
            else:
                response = await call_next(request)
        except Exception:  # noqa: BLE001  last-resort 500 that still carries the request id
            log.exception("unhandled error")
            response = problem_response("internal_error", f"unexpected error (requestId {rid})")
        response.headers["X-Request-Id"] = rid
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Cache-Control", "no-store")
        metrics.observe(request.method, metrics.route_of(request.scope), response.status_code, time.perf_counter() - started)
        log.info("request", extra={"method": request.method, "path": request.url.path, "status": response.status_code,
                                   "ms": round((time.perf_counter() - started) * 1000)})
        request_id_var.reset(token)
        return response


def create_app(settings: Settings | None = None, provider=None, start_runner: bool = True) -> FastAPI:
    setup_logging()
    settings = settings or Settings.from_env()
    store = Store(settings.data_dir)
    provider = provider or build_provider(settings)
    runner = Runner(settings, store, provider)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if start_runner:
            runner.start()
        yield
        runner.stop()

    app = FastAPI(title="ALP Pipeline API", version="1.0.0", lifespan=lifespan)
    app.state.settings, app.state.store, app.state.provider, app.state.runner = settings, store, provider, runner
    app.add_middleware(RequestContext)

    @app.exception_handler(ProblemError)
    async def _problem(_req: Request, exc: ProblemError):
        return problem_response(exc.code, exc.detail, exc.status, exc.errors, exc.retry_after)

    @app.exception_handler(RequestValidationError)
    async def _validation(_req: Request, exc: RequestValidationError):
        errors = [{"path": "/".join(str(p) for p in e["loc"]), "message": str(e["msg"])[:300]} for e in exc.errors()]
        return problem_response("validation_failed", "the request violates the contract", 422, errors[:20])

    @app.exception_handler(StarletteHTTPException)
    async def _http(_req: Request, exc: StarletteHTTPException):
        code = STATUS_CODES.get(exc.status_code, "internal_error" if exc.status_code >= 500 else "validation_failed")
        return problem_response(code, str(exc.detail), exc.status_code)

    for module in (health, sources, preview, jobs, drafts, pages, mindmap, suggest, lesson):
        app.include_router(module.router)
    return app


app = create_app()
