"""Changes to a draft that need the model: one page again as Explain, Short or Skip (plan phase 8), and its English (phase 9).

Nothing of the draft is stored here: the caller gets the whole changed draft and saves it as a new revision.
"""
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.api.drafts import get_draft
from app.errors import ProblemError
from app.jobs.store import read_json, write_json
from app.llm.adapter import InvalidOutput, QuotaExhausted, UpstreamUnavailable
from app.stages.english import update_english
from app.stages.rewrite import NothingLeft, rewrite_page
from app.util.contracts import errors_for
from app.util.timeutil import utcnow

router = APIRouter()


class RewriteRequest(BaseModel):
    mode: Literal["explain", "short", "skip"]
    draft: dict[str, Any]


def _page(draft: dict, number: int) -> dict:
    page = next((p for p in draft["content"].get("pages", []) if p["n"] == number), None)
    if page is None:
        raise ProblemError("not_found", f"the draft has no page {number}")
    return page


class EnglishRequest(BaseModel):
    draft: dict[str, Any]


@router.post("/v1/drafts/{draft_id}/english")
def make_english(draft_id: str, body: EnglishRequest, request: Request) -> dict:
    """Write the English that is missing or out of date. Nothing is stored: the studio saves the answer."""
    errors = errors_for("draft.schema.json", body.draft)
    if errors or body.draft.get("draftId") != draft_id:
        raise ProblemError("validation_failed", "The draft sent is not this draft.", errors=errors[:20] or None)
    if body.draft["content"]["targetLanguage"] == "en":
        raise ProblemError("validation_failed", "This chapter is already in English.")
    try:
        draft, made = update_english(request.app.state.provider, body.draft)
    except QuotaExhausted as q:
        wait = max(1, int((q.retry_at - utcnow()).total_seconds()))
        raise ProblemError("quota_exhausted", "The AI service has used today's quota. Try again later.", retry_after=wait) from q
    except UpstreamUnavailable as u:
        raise ProblemError("upstream_unavailable", "The AI service is not reachable. Try again in a minute.") from u
    errors = errors_for("draft.schema.json", draft)
    if errors:
        raise ProblemError("schema_mismatch", "The English made does not fit the draft (pipeline bug).", errors=errors[:20])
    return {"draft": draft, "made": made}


@router.get("/v1/drafts/{draft_id}/pages/{number}/picture")
def page_picture(draft_id: str, number: int, request: Request) -> FileResponse:
    page = _page(get_draft(draft_id, request), number)
    path = request.app.state.store.draft_media_dir(draft_id) / Path(page.get("image", "")).name
    if not page.get("image") or not path.is_file():
        raise ProblemError("not_found", f"draft {draft_id} has no picture of page {number}")
    return FileResponse(path, media_type="image/jpeg")


@router.post("/v1/drafts/{draft_id}/pages/{number}/rewrite")
def rewrite(draft_id: str, number: int, body: RewriteRequest, request: Request) -> dict:
    store = request.app.state.store
    stored = read_json(store.draft_pages_path(draft_id)) if store.safe_id(draft_id) else None
    if stored is None:
        raise ProblemError("not_found", "The text read from this draft's pages is not kept, so a page cannot be made again. "
                                        "Generate the draft again.")
    errors = errors_for("draft.schema.json", body.draft)
    if errors or body.draft.get("draftId") != draft_id:
        raise ProblemError("validation_failed", "The draft sent is not this draft.", errors=errors[:20] or None)
    _page(body.draft, number)
    try:
        draft, last = rewrite_page(request.app.state.provider, body.draft, stored, number, body.mode, store.draft_media_dir(draft_id))
    except NothingLeft as e:
        raise ProblemError("validation_failed", str(e)) from e
    except QuotaExhausted as q:
        wait = max(1, int((q.retry_at - utcnow()).total_seconds()))
        raise ProblemError("quota_exhausted", "The AI service has used today's quota. Try again later.", retry_after=wait) from q
    except UpstreamUnavailable as u:
        raise ProblemError("upstream_unavailable", "The AI service is not reachable. Try again in a minute.") from u
    except InvalidOutput as e:
        raise ProblemError("schema_mismatch", "The AI did not return a usable page. Try again.") from e
    errors = errors_for("draft.schema.json", draft)
    if errors:
        raise ProblemError("schema_mismatch", "The page made does not fit the draft (pipeline bug).", errors=errors[:20])
    write_json(store.draft_pages_path(draft_id), stored | {"lastParagraph": last})
    return {"draft": draft}
