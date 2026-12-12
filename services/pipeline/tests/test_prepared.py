"""Prepared drafts: the replay needs the exact file, class and language, and never calls a model."""
import hashlib
import json

from app.jobs.context import JobContext
from app.jobs.draft_job import run_draft
from app.jobs.store import Store, read_json
from tests.conftest import ROOT, make_settings


class NoModel:
    def __getattr__(self, name):
        raise AssertionError(f"a prepared draft must not call the model ({name})")


def build(tmp_path, class_code):
    settings = make_settings(tmp_path / "data")
    store = Store(settings.data_dir)
    pdf = b"%PDF-1.4 test"
    store.source_dir("SRC").mkdir(parents=True)
    (store.source_dir("SRC") / "original.pdf").write_bytes(pdf)
    folder = settings.data_dir / "prepared" / "sample"
    (folder / "media").mkdir(parents=True)
    (folder / "media" / "figure-1.png").write_bytes(b"png")
    golden = ROOT / "contracts/fixtures/golden-pack-v1"
    parts = {n: json.loads((golden / f"{n}.json").read_text(encoding="utf-8")) for n in ("content", "glossary", "study", "mindmap", "qa")}
    draft = {"schemaVersion": "1.0", "draftId": "draft-prepared", "chapterId": parts["content"]["chapterId"], "revision": 1,
             **parts, "flags": [], "review": {"status": "draft"}}
    (folder / "draft.json").write_text(json.dumps(draft, ensure_ascii=False), encoding="utf-8")
    (folder / "prepared.json").write_text(json.dumps({"sha256": hashlib.sha256(pdf).hexdigest(), "classCodes": ["AAAAAA"],
                                                      "targetLanguage": "hi", "pages": 3, "seconds": 0}), encoding="utf-8")
    request = {"kind": "draft", "chapterId": "magnets", "sourceId": "SRC", "targetLanguage": "hi", "title": "Magnets",
               "classCode": class_code, "lockedTerms": []}
    job, _ = store.create_job("draft", f"key-{class_code}-12345", request)
    return JobContext(job, settings, store, NoModel()), store


def test_the_listed_class_gets_the_prepared_draft(tmp_path):
    ctx, store = build(tmp_path, "AAAAAA")
    run_draft(ctx)
    job = store.get(ctx.job_id)
    assert job["status"] == "succeeded" and job["result"]["draftId"].startswith("draft-prepared-")
    draft = read_json(store.draft_path(job["result"]["draftId"]))
    assert draft["chapterId"] == draft["content"]["chapterId"] == draft["qa"]["chapterId"] == "magnets"
    assert draft["content"]["title"]["source"] == "Magnets"
    assert (store.draft_media_dir(draft["draftId"]) / "figure-1.png").is_file()


def test_another_class_goes_the_normal_way(tmp_path):
    ctx, _ = build(tmp_path, "BBBBBB")
    from app.jobs import prepared
    assert prepared.find(ctx) is None
