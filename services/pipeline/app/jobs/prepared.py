"""Prepared drafts: a test class gets a hand-written draft for one exact file, without any AI call.

DATA_DIR/prepared/<name>/ holds prepared.json ({sha256, classCodes, targetLanguage, pages, seconds}), draft.json,
media/ and, when the draft has an audio lesson, its clips in lesson/ (app/stages/lesson.py, ready_made). A draft job replays it when the uploaded file, the class and the language all match; the usual stages and
progress are shown, spread over `seconds`. Nothing is in the repository: no folder, no replay.
"""
import hashlib
import shutil
import time
from pathlib import Path

from app.jobs.context import JobContext, JobFailure
from app.jobs.store import read_json, write_json
from app.stages.localize import add_languages
from app.stages.pages import render_pages
from app.util.contracts import errors_for
from app.util.nfc import nfc

DRAFT_PREFIX = "draft-prepared-"
MODEL_NAME = "prepared-sample"  # recorded in the pack manifest instead of a model id
# (stage, first percent, last percent, share of the time)
DRAFT_STAGES = (("extract", 1, 14, 0.20), ("pages", 15, 39, 0.20), ("ids", 40, 41, 0.05), ("translate", 42, 58, 0.25),
                ("verify", 60, 74, 0.10), ("generate", 75, 99, 0.20))


def find(ctx: JobContext) -> Path | None:
    req = ctx.request
    original = ctx.store.source_dir(req["sourceId"]) / "original.pdf"
    root = ctx.settings.data_dir / "prepared"
    if not req.get("classCode") or not original.is_file() or not root.is_dir():
        return None
    digest = hashlib.sha256(original.read_bytes()).hexdigest()
    for meta_path in sorted(root.glob("*/prepared.json")):
        meta = read_json(meta_path)
        if (meta["sha256"] == digest and req["classCode"] in meta["classCodes"]
                and meta["targetLanguage"] == req["targetLanguage"]):
            return meta_path.parent
    return None


def walk(ctx: JobContext, stage: str, start: int, end: int, seconds: float, steps: int = 10) -> None:
    """Show a stage's progress over `seconds`. Each step also notices a cancel request."""
    tick = ctx.ticker(stage, start, end)
    for n in range(1, steps + 1):
        tick(n / steps)
        time.sleep(seconds / steps)


def run_prepared_draft(ctx: JobContext, folder: Path) -> None:
    req, store = ctx.request, ctx.store
    meta = read_json(folder / "prepared.json")
    for stage, start, end, share in DRAFT_STAGES:
        walk(ctx, stage, start, end, meta["seconds"] * share, meta["pages"] if stage in ("extract", "pages") else 10)
    draft = read_json(folder / "draft.json")
    draft["draftId"] = DRAFT_PREFIX + ctx.job_id.lower()
    for doc in (draft, draft["content"], draft["glossary"], draft["study"], draft["mindmap"], draft["qa"]):
        doc["chapterId"] = req["chapterId"]
    if req.get("title", "").strip():
        draft["content"]["title"]["source"] = nfc(req["title"].strip())
    errors = errors_for("draft.schema.json", draft)
    if errors:
        raise JobFailure("schema_mismatch", "The prepared draft does not match draft.schema.json.", errors[:20])
    media = folder / "media"
    if media.is_dir():
        target = store.draft_media_dir(draft["draftId"])
        shutil.rmtree(target, ignore_errors=True)
        shutil.copytree(media, target)
    pages = draft["content"].get("pages")
    if pages:  # the page pictures are drawn from the uploaded file, so a prepared draft only has to name the pages
        images = render_pages(store.source_dir(req["sourceId"]), {"kind": "pdf"}, store.draft_media_dir(draft["draftId"]))
        for page in pages:
            if 1 <= page["n"] <= len(images):
                page["image"] = images[page["n"] - 1]
    draft = add_languages(ctx.provider, draft, req.get("languages") or [], ctx.settings.data_dir, ctx.ticker("generate", 99, 99))
    write_json(store.draft_path(draft["draftId"]), draft)
    store.update(ctx.job_id, status="succeeded", stage="done", percent=100, result={"draftId": draft["draftId"]})
