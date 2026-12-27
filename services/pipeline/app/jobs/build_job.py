"""Build job: audio -> embed -> package -> done. Never re-translates, re-numbers or re-orders approved text."""
from app.config import lesson_voice
from app.jobs import prepared
from app.jobs.context import JobContext
from app.jobs.store import read_json, write_json
from app.llm.local import LocalModelMissing
from app.stages import lesson, localize
from app.stages.audio import run_audio
from app.stages.embed import run_embeddings
from app.stages.package import run_validator, validation_failure, write_pack, zip_pack


def voice_key(settings) -> str:
    """What makes two recordings of the same words differ. The teacher's preview uses the same key (app/api/lesson.py)."""
    voices = ",".join(lesson_voice(s) for s in ("teacher", "student"))
    return f"{settings.provider}|{settings.model_tts}|{voices}"


def _remember_models(ctx: JobContext, extra: list[str] | None = None) -> list[str]:
    path = ctx.dir / "models.json"
    models = sorted(set(read_json(path) or []) | set(ctx.provider.models_used()) | set(extra or []))
    write_json(path, models)
    return models


def run_build(ctx: JobContext) -> None:
    req, provider = ctx.request, ctx.provider
    draft, options = req["draft"], req.get("options") or {}
    levels = options.get("audioLevels") or ["simple", "standard"]
    pack_dir = ctx.dir / "pack"
    provider.reset_models_used()
    warnings: list[str] = []

    ready_made = draft["draftId"].startswith(prepared.DRAFT_PREFIX)
    if ready_made:  # a test draft: show the stages, record only its lesson (whose clips are ready too), call no model
        prepared.walk(ctx, "audio", 1, 69, 9)
        prepared.walk(ctx, "embed", 70, 84, 3)
        options = {"audio": False, "embeddings": False}
        _remember_models(ctx, [prepared.MODEL_NAME])
    ctx.progress("audio", 1)
    cache_dir = ctx.settings.data_dir / "audio-cache"
    spoken_until = 35 if lesson.publishable(draft) else 69  # the audio lesson takes the second half of the stage
    if options.get("audio", True) and not (pack_dir / "audio.json").is_file():
        try:
            cached = run_audio(provider, draft, levels, pack_dir, ctx.dir, ctx.ticker("audio", 1, spoken_until),
                               cache_dir=cache_dir,
                               key_prefix=f"{ctx.settings.provider}|{ctx.settings.model_tts}")
            _remember_models(ctx, cached)
        except LocalModelMissing as exc:
            warnings.append(f"audio skipped: {exc}")
    if (ready_made or options.get("audio", True)) and lesson.publishable(draft):
        try:
            # English, then every language whose lesson words the teacher approved.
            spoken = [code for code in draft.get("translations") or {} if localize.publishable(draft, code)]
            share = (69 - spoken_until) / (1 + len(spoken))
            for number, code in enumerate(["en", *spoken]):
                if (pack_dir / lesson.lesson_file(code)).is_file():
                    continue
                told = draft if code == "en" else draft | {"lesson": localize.lesson_in(draft, code)}
                start = spoken_until + number * share
                recorded = lesson.run_lesson(provider, told, pack_dir, ctx.ticker("audio", int(start), int(start + share)),
                                             cache_dir, voice_key(ctx.settings), code)
                _remember_models(ctx, recorded)
        except LocalModelMissing as exc:
            lesson.drop_lesson(pack_dir)
            warnings.append(f"audio lesson skipped: {exc}")
    models = _remember_models(ctx)
    ctx.progress("embed", 70)
    if options.get("embeddings", True) and not (pack_dir / "embeddings.json").is_file():
        try:
            run_embeddings(provider, draft, pack_dir, ctx.dir, ctx.ticker("embed", 70, 84))
        except LocalModelMissing as exc:
            warnings.append(f"embeddings skipped: {exc}")
    models = _remember_models(ctx)
    ctx.progress("package", 85)
    manifest = write_pack(pack_dir, draft, req["license"], req["version"], models, ctx.store.draft_media_dir(draft["draftId"]))
    ok, lines = run_validator(pack_dir)
    if not ok:
        raise validation_failure(lines)
    ctx.progress("package", 95)
    client_bytes = zip_pack(pack_dir, ctx.store.artifact_path(ctx.job_id))
    result = {"artifactUrl": f"/v1/jobs/{ctx.job_id}/artifact", "clientBytes": client_bytes}
    ctx.store.update(ctx.job_id, status="succeeded", stage="done", percent=100, result=result)
    if warnings or manifest:
        write_json(ctx.dir / "build-warnings.json", warnings + [ln for ln in lines if ln.startswith("WARN")])
