"""The audio lesson of a draft, written one step at a time, and the recording of one line (app/stages/lesson.py).

Nothing of the draft is stored here: the studio saves the answer as a new revision. Recordings go to the build's audio cache.
"""
from typing import Any, Literal

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.config import LANGUAGE_NAMES
from app.errors import ProblemError
from app.jobs.build_job import voice_key
from app.llm.adapter import InvalidOutput, QuotaExhausted, UpstreamUnavailable
from app.stages.lesson import NotReady, plan_lesson, record_line, write_topic
from app.stages.localize import NotReady as LanguageNotReady
from app.stages.localize import localize
from app.util.contracts import errors_for
from app.util.timeutil import utcnow

router = APIRouter()


class LessonRequest(BaseModel):
    draft: dict[str, Any]
    step: Literal["plan", "write"]
    topicId: str | None = None


class LanguageRequest(BaseModel):
    draft: dict[str, Any]


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    speaker: Literal["teacher", "student"]
    language: str = Field(default="en", pattern=r"^[a-z]{2}$")
    take: int = Field(default=1, ge=1, le=99)


def _ai_problem(exc: Exception, unusable: str) -> ProblemError:
    if isinstance(exc, QuotaExhausted):
        wait = max(1, int((exc.retry_at - utcnow()).total_seconds()))
        return ProblemError("quota_exhausted", "The AI service has used today's quota. Try again later.", retry_after=wait)
    if isinstance(exc, InvalidOutput):
        return ProblemError("schema_mismatch", unusable)
    return ProblemError("upstream_unavailable", "The AI service is not reachable. Try again in a minute.")


@router.post("/v1/drafts/{draft_id}/lesson")
def write_lesson(draft_id: str, body: LessonRequest, request: Request) -> dict:
    errors = errors_for("draft.schema.json", body.draft)
    if errors or body.draft.get("draftId") != draft_id:
        raise ProblemError("validation_failed", "The draft sent is not this draft.", errors=errors[:20] or None)
    provider = request.app.state.provider
    if body.step == "write" and not any(t["id"] == body.topicId for t in body.draft.get("lesson", {}).get("topics", [])):
        raise ProblemError("not_found", f"The lesson has no part {body.topicId}.")
    try:
        lesson = plan_lesson(provider, body.draft) if body.step == "plan" else write_topic(provider, body.draft, str(body.topicId))
    except NotReady as exc:
        raise ProblemError("validation_failed", str(exc)) from exc
    except (QuotaExhausted, UpstreamUnavailable, InvalidOutput) as exc:
        raise _ai_problem(exc, "The AI did not return a usable lesson. Try again.") from exc
    draft = body.draft | {"lesson": lesson}
    errors = errors_for("draft.schema.json", draft)
    if errors:
        raise ProblemError("schema_mismatch", "The lesson made does not fit the draft (pipeline bug).", errors=errors[:20])
    return {"draft": draft}


@router.post("/v1/drafts/{draft_id}/translations/{language}")
def make_language(draft_id: str, language: str, body: LanguageRequest, request: Request) -> dict:
    """Make what is missing or out of date in one language. The studio saves the answer as a new revision."""
    errors = errors_for("draft.schema.json", body.draft)
    if errors or body.draft.get("draftId") != draft_id:
        raise ProblemError("validation_failed", "The draft sent is not this draft.", errors=errors[:20] or None)
    if language not in LANGUAGE_NAMES:
        raise ProblemError("validation_failed", f"{language} is not a language of the app.")
    try:
        draft, made = localize(request.app.state.provider, body.draft, language, request.app.state.settings.data_dir)
    except LanguageNotReady as exc:
        raise ProblemError("validation_failed", str(exc)) from exc
    except (QuotaExhausted, UpstreamUnavailable, InvalidOutput) as exc:
        raise _ai_problem(exc, "The AI did not return usable text. Try again.") from exc
    errors = errors_for("draft.schema.json", draft)
    if errors:
        raise ProblemError("schema_mismatch", "The language made does not fit the draft (pipeline bug).", errors=errors[:20])
    return {"draft": draft, "made": made}


@router.post("/v1/speech")
def speak_line(body: SpeechRequest, request: Request) -> FileResponse:
    settings = request.app.state.settings
    if not body.text.strip():
        raise ProblemError("validation_failed", "There are no words to record.")
    try:
        clip, ms, _ = record_line(request.app.state.provider, settings.data_dir / "audio-cache", voice_key(settings), body.speaker, body.text, body.take, body.language)
    except (QuotaExhausted, UpstreamUnavailable, InvalidOutput) as exc:
        raise _ai_problem(exc, "The line could not be recorded. Try again, or change its words.") from exc
    return FileResponse(clip, media_type="audio/ogg", headers={"X-Duration-Ms": str(ms)})
