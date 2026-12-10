"""Teacher-side suggestions for Insights v2 (studio plan 5.3): a reply to an escalated question and a misconception note.

Both are drafts the teacher edits before anything reaches a learner. Nothing is stored here.
"""
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.api.mindmap import BranchParagraph
from app.errors import ProblemError
from app.llm import prompts
from app.llm.adapter import InvalidOutput, QuotaExhausted, UpstreamUnavailable
from app.llm.schemas import SuggestNoteOut, SuggestReplyOut
from app.stages.study import cite
from app.util.nfc import nfc
from app.util.timeutil import utcnow

router = APIRouter()


class ReplyRequest(BaseModel):
    language: str = Field(min_length=2, max_length=8)
    title: str = Field(default="", max_length=200)
    paragraphs: list[BranchParagraph] = Field(min_length=1, max_length=400)
    question: str = Field(min_length=1, max_length=500)
    paragraphIds: list[str] = Field(default_factory=list, max_length=20)


class NoteOption(BaseModel):
    id: Literal["a", "b", "c", "d", "e"]
    text: str = Field(max_length=500)


class NoteRequest(BaseModel):
    language: str = Field(min_length=2, max_length=8)
    title: str = Field(default="", max_length=200)
    paragraphs: list[BranchParagraph] = Field(min_length=1, max_length=400)
    question: str = Field(min_length=1, max_length=1000)
    options: list[NoteOption] = Field(min_length=2, max_length=5)
    correctOptionId: Literal["a", "b", "c", "d", "e"]
    wrongOptionId: Literal["a", "b", "c", "d", "e"]


def _clean(text: str | None, limit: int) -> str:
    s = nfc(" ".join((text or "").split()))
    return s if len(s) <= limit else s[: limit - 1].rstrip() + "…"


def _ask(request: Request, task: str, language: str, paragraphs: list[BranchParagraph], data: dict, schema, accept):
    provider = request.app.state.provider
    chapter = prompts.chapter_block([{"id": p.id, "text": p.text} for p in paragraphs])
    note = ""
    for _ in range(2):
        system, prompt = prompts.render(task, language, data, chapter=chapter, retry_note=note)
        try:
            out = provider.generate_json(task=task, tier="bulk", system=system, prompt=prompt, schema=schema)
        except QuotaExhausted as q:
            wait = max(1, int((q.retry_at - utcnow()).total_seconds()))
            raise ProblemError("quota_exhausted", "The AI service has used today's quota. Try again later.", retry_after=wait) from q
        except UpstreamUnavailable as u:
            raise ProblemError("upstream_unavailable", "The AI service is not reachable. Try again in a minute.") from u
        except InvalidOutput:
            out = None
        result = accept(out) if out else None
        if result:
            return result
        note = "RETRY. The answer was empty or cited ids that are not in the chapter. Cite only the ids listed."
    raise ProblemError("schema_mismatch", "The AI did not return a usable suggestion twice. Write it yourself or try again.")


@router.post("/v1/suggest/reply")
def suggest_reply(body: ReplyRequest, request: Request) -> dict:
    valid = {p.id for p in body.paragraphs}

    def accept(out: SuggestReplyOut):
        answer = _clean(out.answer, 1000)
        return {"answer": answer, "paragraphIds": cite(out.paragraphIds, valid)} if answer else None

    data = {"title": body.title, "question": body.question, "paragraphIds": [p for p in body.paragraphIds if p in valid]}
    return _ask(request, "suggest_reply", body.language, body.paragraphs, data, SuggestReplyOut, accept)


@router.post("/v1/suggest/note")
def suggest_note(body: NoteRequest, request: Request) -> dict:
    valid = {p.id for p in body.paragraphs}
    if body.wrongOptionId == body.correctOptionId:
        raise ProblemError("validation_failed", "wrongOptionId must differ from correctOptionId.")

    def accept(out: SuggestNoteOut):
        note = _clean(out.note, 300)
        cites = cite(out.paragraphIds, valid)
        return {"note": note, "paragraphIds": cites} if note and cites else None

    data = {"title": body.title, "question": body.question, "options": [o.model_dump() for o in body.options],
            "correctOptionId": body.correctOptionId, "wrongOptionId": body.wrongOptionId}
    return _ask(request, "suggest_note", body.language, body.paragraphs, data, SuggestNoteOut, accept)
