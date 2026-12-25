"""POST /v1/tutor/intent: the first step of the voice tutor."""
from __future__ import annotations

import asyncio
import logging
from typing import Any

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from ..errors import InvalidOutput, ProblemError, QuotaExhausted, UpstreamUnavailable
from ..intent import SYSTEM, IntentOutput, Told, build_prompt, by_rules, from_model
from ..obs import log
from .ask import enforce_rate_limits, read_body

router = APIRouter()
MODEL_SECONDS = 6.0  # the student is waiting in silence; "question" is a fair guess after that


async def tell(state: Any, text: str) -> tuple[Told, str]:
    known = by_rules(text)
    if known:
        return known, "rules"
    try:
        output = await asyncio.wait_for(run_in_threadpool(
            state.provider.generate_json, task="tutor_intent", tier="bulk", system=SYSTEM, prompt=build_prompt(text),
            schema=IntentOutput, thinking="low"), MODEL_SECONDS)
        assert isinstance(output, IntentOutput)
        return from_model(output, text), "model"
    except (QuotaExhausted, UpstreamUnavailable, InvalidOutput, TimeoutError):
        return Told("question"), "fallback"


@router.post("/v1/tutor/intent")
async def tell_intent(request: Request) -> JSONResponse:
    body = await read_body(request)
    errors = request.app.state.contract.intent_request_errors(body)
    if errors:
        raise ProblemError(422, "validation_failed", "The request does not match IntentRequest.", errors=errors)
    enforce_rate_limits(request, body["classCode"])
    told, method = await tell(request.app.state, body["text"])
    log(logging.INFO, "intent told", intent=told.intent, method=method)  # never the text
    return JSONResponse({"intent": told.intent, **({"message": told.message} if told.message else {})})
