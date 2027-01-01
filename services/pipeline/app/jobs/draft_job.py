"""Draft job: extract -> pages -> ids -> translate -> verify -> generate.

A file with pages (PDF or picture) is explained page by page (stage pages) and keeps a picture of every page; pasted text
has no pages and goes straight from extract to ids."""
import shutil

from app.jobs import prepared
from app.jobs.context import JobContext, JobFailure
from app.jobs.store import read_json, write_json
from app.stages.assemble import assemble_content
from app.stages.english import generate_english
from app.stages.extract import extract
from app.stages.flags import FlagBook
from app.stages.glossary import build_glossary
from app.stages.lesson import write_whole_lesson
from app.stages.localize import add_languages
from app.stages.pages import add_page_flags, run_pages
from app.stages.segment import build_ids
from app.stages.study import generate_study
from app.stages.translate import translate_sentences
from app.stages.verify import run_verify
from app.util.contracts import errors_for
from app.util.nfc import nfc_deep


def _humanise(chapter_id: str) -> str:
    return chapter_id.replace("-", " ").capitalize()


def run_draft(ctx: JobContext) -> None:
    folder = prepared.find(ctx)
    if folder:
        prepared.run_prepared_draft(ctx, folder)
        return
    req, store, provider = ctx.request, ctx.store, ctx.provider
    language, chapter_id = req["targetLanguage"], req["chapterId"]
    meta = read_json(store.source_dir(req["sourceId"]) / "meta.json")
    if meta is None:
        raise JobFailure("not_found", f"source {req['sourceId']} no longer exists")
    locked = [{"en": t["en"].strip(), "localized": t["localized"].strip()} for t in req.get("lockedTerms", [])
              if t["en"].strip() and t["localized"].strip()]

    paged = meta["kind"] != "txt"
    source_dir = store.source_dir(req["sourceId"])
    ctx.progress("extract", 1)
    extracted = ctx.stage("extract", lambda: extract(provider, source_dir, meta, language, ctx.dir / "media",
                                                     ctx.ticker("extract", 1, 14), describe=not paged))
    if not any(b["text"].strip() or b["kind"] == "figure" for b in extracted["blocks"]):
        raise JobFailure("validation_failed", "No text could be read from the source. Try a clearer file or paste the text.")
    material = extracted
    if paged:
        ctx.progress("pages", 15)
        material = ctx.stage("pages", lambda: run_pages(provider, language, extracted, source_dir, meta, ctx.dir / "media",
                                                        ctx.ticker("pages", 15, 39)))
        if not material["blocks"]:
            raise JobFailure("validation_failed", "Every page looks like it has nothing to study. Check the file.")
    ctx.progress("ids", 40 if paged else 15)

    def number() -> dict:
        ids = build_ids(nfc_deep(material), _humanise(chapter_id), req.get("title"))
        if paged:
            ids.update(pages=nfc_deep(material["pages"]), notes=material["notes"])
        return ids

    ids = ctx.stage("ids", number)
    ctx.progress("translate", 42 if paged else 25)
    translated = ctx.stage("translate", lambda: _translate(ctx, ids, meta, language, chapter_id, locked))
    ctx.progress("verify", 60)
    verified = ctx.stage("verify", lambda: _verify(ctx, translated, ids, language))
    ctx.progress("generate", 75)
    flags = FlagBook(verified["flags"])
    generated = generate_study(provider, language, verified["content"], verified["glossary"], flags, ctx.ticker("generate", 75, 88))
    english = generate_english(provider, {"content": verified["content"], "glossary": verified["glossary"], **generated})
    draft_id = f"draft-{ctx.job_id.lower()}"
    draft = {"schemaVersion": "1.0", "draftId": draft_id, "chapterId": chapter_id, "revision": 1,
             "content": verified["content"], "glossary": verified["glossary"], **generated,
             "flags": flags.flags, "review": {"status": "draft"}}
    if english:
        draft["english"] = english
    draft = write_whole_lesson(provider, draft, ctx.ticker("generate", 88, 95))
    draft = add_languages(provider, draft, req.get("languages") or [], ctx.settings.data_dir, ctx.ticker("generate", 95, 99))
    draft = nfc_deep(draft)
    errors = errors_for("draft.schema.json", draft)
    if errors:
        raise JobFailure("schema_mismatch", "The generated draft does not match draft.schema.json (pipeline bug).", errors[:20])
    media = ctx.dir / "media"
    if media.is_dir():
        target = store.draft_media_dir(draft_id)
        shutil.rmtree(target, ignore_errors=True)
        shutil.copytree(media, target)
    write_json(store.draft_path(draft_id), draft)
    if paged:
        # What a later "make this page again" needs: the text read from each page and where its pictures are.
        last = max(int(p["id"][1:]) for p in draft["content"]["paragraphs"])
        write_json(store.draft_pages_path(draft_id), {"extracted": extracted, "lastParagraph": last})
    store.update(ctx.job_id, status="succeeded", stage="done", percent=100, result={"draftId": draft_id})


def _translate(ctx: JobContext, ids: dict, meta: dict, language: str, chapter_id: str, locked: list[dict]) -> dict:
    provider = ctx.provider
    flags = FlagBook()
    source_paras = [{"id": p["id"], "text": " ".join(s["source"] for s in p["sentences"])} for p in ids["paragraphs"]]
    glossary = build_glossary(provider, language, source_paras, locked, chapter_id)
    paged = bool(ids.get("pages"))
    ctx.progress("translate", 45 if paged else 30)
    sentences = [{"id": s["id"], "source": s["source"]} for p in ids["paragraphs"] if p["kind"] != "equation" for s in p["sentences"]]
    if ids["titleSentenceId"] is None:
        sentences.insert(0, {"id": "title", "source": ids["title"]})
    sentences += [{"id": f"page-{p['n']}", "source": p["title"]} for p in ids.get("pages", [])]
    translations = translate_sentences(provider, language, sentences, glossary_locked(glossary),
                                       ctx.ticker("translate", 45 if paged else 30, 58))
    content = assemble_content(chapter_id, language, ids, translations, glossary["terms"], flags,
                               provider.confidence_cap, meta)
    if paged:
        add_page_flags(flags, content, ids["notes"])
    return {"glossary": glossary, "content": nfc_deep(content), "flags": flags.flags}


def glossary_locked(glossary: dict) -> list[dict]:
    return [{"en": t["en"], "localized": t["localized"]} for t in glossary["terms"] if t["status"] == "locked"]


def _verify(ctx: JobContext, translated: dict, ids: dict, language: str) -> dict:
    flags = FlagBook(translated["flags"])
    content = translated["content"]
    run_verify(ctx.provider, language, content, translated["glossary"], ids, flags)
    return {"glossary": translated["glossary"], "content": content, "flags": flags.flags}

