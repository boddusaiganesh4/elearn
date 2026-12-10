from __future__ import annotations

import json
import logging
import sys
import time
from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi import FastAPI, Header, Response
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent))
from openapi_check import ROOT, OpenApi  # noqa: E402

from app.config import Settings  # noqa: E402
from app.limits import DailyBudget  # noqa: E402
from app.llm import FakeProvider, TutorModelOutput  # noqa: E402
from app.main import create_app  # noqa: E402
from app.obs import JsonFormatter  # noqa: E402

FIXTURES = ROOT / "contracts" / "fixtures"
CHAPTER = "how-plants-make-food"
CODE = "K7M2QX"
SERVICE_TOKEN = "test-service"
ASK = "/v1/tutor/ask"
CHLOROPHYLL_HI = "क्लोरोफिल क्या है?"
OUT_OF_CHAPTER = "Who won the cricket world cup in 2011?"


def ask_body(question: str = CHLOROPHYLL_HI, **overrides: Any) -> dict[str, Any]:
    body = {"classCode": CODE, "chapterId": CHAPTER, "chapterVersion": 1, "question": question,
            "mode": "new_to_this", "readingLevel": "simple", "history": []}
    return {**body, **overrides}


OTHER_CODE = "AAAAA1"


def make_registry(listed_version: int = 1, layout: str = "v1") -> FastAPI:
    """A tiny registry double that serves the golden packs and the example class (written from registry.yaml).
    layout "v2" serves class packs (/class-packs/{code}/...): class OTHER_CODE lists the same chapterId, and its
    version 1 is the golden v2 pack, so a cache that ignored the class would answer from the wrong pack."""
    app = FastAPI()
    app.state.hits = []
    app.state.fail = None

    def problem(status: int, code: str) -> Response:
        return JSONResponse({"type": f"urn:alp:problem:{code}", "title": code, "status": status, "code": code},
                            status_code=status, media_type="application/problem+json")

    @app.get("/v1/classes/{code}")
    def class_index(code: str) -> Response:
        app.state.hits.append(f"class:{code}")
        if app.state.fail:
            return problem(app.state.fail, "upstream_unavailable")
        if code != CODE and not (layout == "v2" and code == OTHER_CODE):
            return problem(404, "not_found")
        index = json.loads((FIXTURES / "class-index.example.json").read_text(encoding="utf-8"))
        index["classCode"] = code
        index["chapters"][0]["version"] = listed_version
        if layout == "v2":
            index["chapters"][0]["manifestUrl"] = f"/class-packs/{code}/{CHAPTER}/{listed_version}/manifest.json"
        return JSONResponse(index)

    def serve(version: int, path: str, server_files: bool) -> Response:
        pack = FIXTURES / f"golden-pack-v{version}"
        manifest = json.loads((pack / "manifest.json").read_text(encoding="utf-8"))
        role = {f["path"]: f["role"] for f in manifest["files"]}
        allowed = path == "manifest.json" or (path in role and (server_files or role[path] == "client"))
        if app.state.fail or not allowed or not (pack / path).is_file():
            return problem(app.state.fail or 404, "not_found")
        return Response((pack / path).read_bytes(), media_type="application/json")

    if layout == "v2":
        def pick(code: str, chapter: str, version: int) -> int | None:
            if chapter != CHAPTER:
                return None
            if code == CODE and version in (1, 2):
                return version
            return 2 if code == OTHER_CODE and version == 1 else None

        @app.get("/class-packs/{code}/{chapter}/{version}/{path:path}")
        def class_public(code: str, chapter: str, version: int, path: str) -> Response:
            app.state.hits.append(f"public:{code}:{version}:{path}")
            real = pick(code, chapter, version)
            return serve(real, path, False) if real else problem(404, "not_found")

        @app.get("/internal/class-packs/{code}/{chapter}/{version}/{path:path}")
        def class_internal(
            code: str, chapter: str, version: int, path: str, x_service_token: str | None = Header(default=None)
        ) -> Response:
            app.state.hits.append(f"internal:{code}:{version}:{path}")
            if x_service_token != SERVICE_TOKEN:
                return problem(401, "unauthorized")
            real = pick(code, chapter, version)
            return serve(real, path, True) if real else problem(404, "not_found")

        return app

    @app.get("/packs/{chapter}/{version}/{path:path}")
    def public(chapter: str, version: int, path: str) -> Response:
        app.state.hits.append(f"public:{version}:{path}")
        return serve(version, path, False) if chapter == CHAPTER and version in (1, 2) else problem(404, "not_found")

    @app.get("/internal/packs/{chapter}/{version}/{path:path}")
    def internal(chapter: str, version: int, path: str, x_service_token: str | None = Header(default=None)) -> Response:
        app.state.hits.append(f"internal:{version}:{path}")
        if x_service_token != SERVICE_TOKEN:
            return problem(401, "unauthorized")
        return serve(version, path, True) if chapter == CHAPTER and version in (1, 2) else problem(404, "not_found")

    return app


def make_settings(**overrides: Any) -> Settings:
    base = Settings(service_token=SERVICE_TOKEN, rate_class_per_min=1000, rate_ip_per_min=1000, repo_root=ROOT,
                    cors_origins=("http://localhost:5105",))
    return replace(base, **overrides)


class Harness:
    def __init__(self, client: TestClient, registry: FastAPI, provider: Any) -> None:
        self.client, self.registry, self.provider = client, registry, provider

    def ask(self, question: str = CHLOROPHYLL_HI, **overrides: Any) -> httpx.Response:
        return self.client.post(ASK, json=ask_body(question, **overrides))


class ScriptedProvider:
    """Returns a prepared model output (or raises, or is slow) and counts calls. embed is never expected."""

    semantic = False

    def __init__(self, output: TutorModelOutput | None = None, error: Exception | None = None, delay: float = 0.0) -> None:
        self.output, self.error, self.delay, self.calls = output, error, delay, 0

    def generate_json(self, **_: Any) -> TutorModelOutput:
        self.calls += 1
        time.sleep(self.delay)
        if self.error:
            raise self.error
        assert self.output is not None
        return self.output

    def embed(self, texts: list[str], *, kind: str) -> list[list[float]]:
        raise AssertionError("embed must not be called by the lexical path")

    def usage(self) -> dict[str, Any]:
        return {"requestsToday": self.calls, "paused": False, "resumesAt": None}


def output(answer: str, ids: list[str], grounded: bool = True, follow_ups: list[str] | None = None) -> TutorModelOutput:
    return TutorModelOutput(grounded=grounded, answer=answer, paragraph_ids=ids, follow_ups=follow_ups or [])


@pytest.fixture
def make_harness() -> Iterator[Any]:
    clients: list[TestClient] = []

    def build(settings: Settings | None = None, provider: Any = None, listed_version: int = 1, layout: str = "v1") -> Harness:
        settings = settings or make_settings()
        registry = make_registry(listed_version, layout)
        provider = provider or FakeProvider(DailyBudget(settings.daily_request_budget), settings.fake_quota_after)
        app = create_app(settings, provider=provider, registry_transport=httpx.ASGITransport(app=registry),
                         registry_backoffs=(0.0, 0.0))
        client = TestClient(app)
        client.__enter__()
        clients.append(client)
        return Harness(client, registry, provider)

    yield build
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def harness(make_harness: Any) -> Harness:
    return make_harness()


@pytest.fixture(scope="session")
def openapi() -> OpenApi:
    return OpenApi("tutor-gateway.yaml")


@pytest.fixture
def log_lines() -> Iterator[list[str]]:
    lines: list[str] = []

    class Capture(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            lines.append(JsonFormatter().format(record))

    handler = Capture()
    logger = logging.getLogger("alp")
    logger.addHandler(handler)
    yield lines
    logger.removeHandler(handler)
