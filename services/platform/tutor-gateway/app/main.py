"""Tutor-gateway app factory. Run: python -m app, or uvicorn app.main:create_app --factory --port 8104."""
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .cache import TtlCache
from .config import Settings
from .contract import ContractValidator
from .errors import install_error_handlers
from .limits import DailyBudget, RateLimiter
from .llm import LlmProvider, build_provider
from .obs import RequestContextMiddleware, setup_logging
from .postprocess import Outcome
from .registry import RegistryClient
from .routers import ask, health, intent

ANSWER_TTL_SECONDS = 24 * 60 * 60
ANSWER_CACHE_SIZE = 2000
EXPOSED_HEADERS = ["Retry-After", "X-Request-Id"]
ALLOWED_HEADERS = ["Content-Type", "X-Request-Id"]


def create_app(settings: Settings | None = None, *, provider: LlmProvider | None = None,
               registry_transport: httpx.AsyncBaseTransport | None = None,
               registry_backoffs: tuple[float, ...] = (0.5, 1.0)) -> FastAPI:
    settings = settings or Settings.from_env()
    assert settings.repo_root is not None
    setup_logging()
    registry = RegistryClient(settings.registry_url, settings.service_token, transport=registry_transport,
                              backoffs=registry_backoffs)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await registry.aclose()

    app = FastAPI(title="ALP Tutor Gateway API", version="1.0.0", docs_url=None, redoc_url=None, openapi_url=None,
                  lifespan=lifespan)
    app.state.settings = settings
    app.state.registry = registry
    app.state.provider = provider or build_provider(settings, DailyBudget(settings.daily_request_budget))
    app.state.contract = ContractValidator(settings.repo_root)
    app.state.class_limiter = RateLimiter(settings.rate_class_per_min)
    app.state.ip_limiter = RateLimiter(settings.rate_ip_per_min)
    app.state.answers = TtlCache[tuple[str, int, str, str, str], Outcome](ANSWER_CACHE_SIZE, ANSWER_TTL_SECONDS)
    install_error_handlers(app)
    app.include_router(health.router)
    app.include_router(ask.router)
    app.include_router(intent.router)
    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(CORSMiddleware, allow_origins=list(settings.cors_origins), allow_methods=["GET", "POST", "OPTIONS"],
                       allow_headers=ALLOWED_HEADERS, expose_headers=EXPOSED_HEADERS)
    return app
