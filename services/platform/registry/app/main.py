"""Registry app factory. Run: uvicorn app.main:create_app --factory --port 8103 (or python -m app)."""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import Settings
from .errors import install_error_handlers
from .obs import RequestContextMiddleware, setup_logging
from .routers import classes, files, health, packs
from .storage import Storage

EXPOSED_HEADERS = ["ETag", "Content-Length", "Accept-Ranges", "Content-Range", "Retry-After", "X-Request-Id"]
ALLOWED_HEADERS = ["Authorization", "Content-Type", "If-None-Match", "If-Range", "Range", "X-Request-Id", "X-Service-Token"]


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    setup_logging()
    storage = Storage(settings.data_dir)
    storage.init()
    app = FastAPI(title="ALP Registry API", version="1.0.0", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.settings = settings
    app.state.storage = storage
    install_error_handlers(app)
    for module in (health, classes, packs, files):
        app.include_router(module.router)
    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins,
                       allow_methods=["GET", "HEAD", "PUT", "POST", "OPTIONS"], allow_headers=ALLOWED_HEADERS,
                       expose_headers=EXPOSED_HEADERS)
    return app
