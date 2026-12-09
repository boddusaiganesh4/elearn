from fastapi import APIRouter, Request

from app.errors import ProblemError
from app.jobs.store import read_json

router = APIRouter()


@router.get("/v1/drafts/{draft_id}")
def get_draft(draft_id: str, request: Request) -> dict:
    store = request.app.state.store
    draft = read_json(store.draft_path(draft_id)) if store.safe_id(draft_id) else None
    if draft is None:
        raise ProblemError("not_found", f"draft {draft_id} does not exist")
    return draft
