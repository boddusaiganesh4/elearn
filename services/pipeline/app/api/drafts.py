from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse

from app.errors import ProblemError
from app.jobs.store import read_json

router = APIRouter()
FIGURE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml"}


@router.get("/v1/drafts/{draft_id}")
def get_draft(draft_id: str, request: Request) -> dict:
    store = request.app.state.store
    draft = read_json(store.draft_path(draft_id)) if store.safe_id(draft_id) else None
    if draft is None:
        raise ProblemError("not_found", f"draft {draft_id} does not exist")
    return draft


@router.get("/v1/drafts/{draft_id}/figures/{figure_id}")
def get_figure(draft_id: str, figure_id: str, request: Request) -> FileResponse:
    """The picture of one figure of a draft. Only files the draft itself lists can be read."""
    store = request.app.state.store
    figures = get_draft(draft_id, request)["content"].get("figures", [])
    figure = next((f for f in figures if f["id"] == figure_id), None)
    path = store.draft_media_dir(draft_id) / Path(figure["file"]).name if figure else None
    if path is None or path.suffix not in FIGURE_TYPES or not path.is_file():
        raise ProblemError("not_found", f"draft {draft_id} has no picture for {figure_id}")
    return FileResponse(path, media_type=FIGURE_TYPES[path.suffix])
