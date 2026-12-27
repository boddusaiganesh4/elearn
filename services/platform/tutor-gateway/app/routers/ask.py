"""POST /v1/tutor/ask: validate, rate limit, resolve the chapter, retrieve, generate, post-process."""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import time
from typing import Any

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from ..cache import normalise_question
from ..errors import InvalidOutput, ProblemError, QuotaExhausted, UpstreamUnavailable
from ..limits import seconds_until
from ..llm import TutorModelOutput
from ..obs import log
from ..postprocess import Outcome, finalize, not_grounded
from ..prompts import build_prompt, build_system
from ..retrieve import ChapterData, retrieve
from ..ulid import new_ulid

router = APIRouter()
MAX_BODY_BYTES = 64 * 1024


class AskResponse(BaseModel):
    """tutor.schema.json#/$defs/AskResponse"""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)
    answer_id: str
    grounded: bool
    answer: str
    paragraph_ids: list[str]
    follow_ups: list[str]
    can_escalate: bool


def render(outcome: Outcome) -> dict[str, Any]:
    response = AskResponse(answer_id=new_ulid(), grounded=outcome.grounded, answer=outcome.answer,
                           paragraph_ids=outcome.paragraph_ids, follow_ups=outcome.follow_ups,
                           can_escalate=not outcome.grounded)
    return response.model_dump(by_alias=True)


async def read_body(request: Request) -> Any:
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > MAX_BODY_BYTES:
        raise ProblemError(413, "payload_too_large", "The request body is too large.")
    raw = await request.body()
    if len(raw) > MAX_BODY_BYTES:
        raise ProblemError(413, "payload_too_large", "The request body is too large.")
    try:
        return json.loads(raw)
    except ValueError as exc:
        raise ProblemError(422, "validation_failed", "The body is not valid JSON.") from exc


def enforce_rate_limits(request: Request, class_code: str) -> None:
    state = request.app.state
    client_ip = request.client.host if request.client else "unknown"
    wait = state.ip_limiter.check(client_ip) or state.class_limiter.check(class_code)
    if wait:
        raise ProblemError(429, "quota_exhausted", "Too many questions. Wait a little and try again.", retry_after_seconds=wait)


def answer_language(chapter: ChapterData, body: dict[str, Any]) -> str:
    """The language the student is reading the chapter in: English when they chose it, else the language of the chapter
    as it was loaded (an added language when the teacher approved it, otherwise the class language)."""
    return "en" if body.get("answerLanguage") == "en" else chapter.language


async def generate(state: Any, chapter: ChapterData, body: dict[str, Any]) -> tuple[Outcome, str]:
    language = answer_language(chapter, body)
    retrieval = await retrieve(chapter, body["question"], state.provider, state.settings)
    if not retrieval.paragraphs:  # nothing relevant: refuse without calling the generation model
        return not_grounded(language), retrieval.method
    system = build_system(language, body["readingLevel"], body["mode"])
    prompt = build_prompt(retrieval.paragraphs, body["question"], body.get("history") or [],
                          english=language == "en" and chapter.language != "en")
    output = await run_in_threadpool(state.provider.generate_json, task="tutor_answer", tier="bulk", system=system,
                                     prompt=prompt, schema=TutorModelOutput, thinking="low")
    assert isinstance(output, TutorModelOutput)
    return finalize(output, retrieval.paragraphs, chapter, language), retrieval.method


async def answer(request: Request, body: dict[str, Any], info: dict[str, Any]) -> Outcome:
    state = request.app.state
    enforce_rate_limits(request, body["classCode"])
    try:
        chapter = await state.registry.resolve(body["classCode"], body["chapterId"], body["chapterVersion"],
                                               body.get("answerLanguage"))
    except UpstreamUnavailable as exc:
        raise ProblemError(503, "upstream_unavailable", "The chapter could not be loaded. Try again later.") from exc
    history = body.get("history") or []
    key = (chapter.chapter_id, chapter.version, normalise_question(body["question"]), body["mode"], body["readingLevel"],
           answer_language(chapter, body))
    # follow-up questions depend on earlier turns, so only stand-alone questions are cached
    cached = None if history else state.answers.get(key)
    if cached is not None:
        info.update(cacheHit=True, method="cache")
        return cached
    try:
        outcome, method = await asyncio.wait_for(generate(state, chapter, body), state.settings.ask_timeout_seconds)
    except QuotaExhausted as exc:
        raise ProblemError(429, "quota_exhausted", "The tutor has reached its limit for now.",
                           retry_after_seconds=seconds_until(exc.retry_at)) from exc
    except (UpstreamUnavailable, InvalidOutput, TimeoutError) as exc:
        raise ProblemError(503, "upstream_unavailable", "The tutor is not available right now.") from exc
    info.update(cacheHit=False, method=method)
    if outcome.from_model and not history:
        state.answers.set(key, outcome)
    return outcome


@router.post("/v1/tutor/ask")
async def ask_tutor(request: Request) -> JSONResponse:
    began = time.perf_counter()
    body = await read_body(request)
    errors = request.app.state.contract.ask_request_errors(body)
    if errors:
        raise ProblemError(422, "validation_failed", "The request does not match AskRequest.", errors=errors)
    # never log the question itself, only a short hash of it
    fields: dict[str, Any] = {"chapterId": body["chapterId"], "chapterVersion": body["chapterVersion"],
                              "questionHash": hashlib.sha256(body["question"].encode("utf-8")).hexdigest()[:12]}
    try:
        outcome = await answer(request, body, fields)
    except ProblemError as exc:
        log(logging.INFO, "ask failed", errorCode=exc.code, ms=round((time.perf_counter() - began) * 1000), **fields)
        raise
    log(logging.INFO, "ask answered", grounded=outcome.grounded, ms=round((time.perf_counter() - began) * 1000), **fields)
    return JSONResponse(render(outcome))
