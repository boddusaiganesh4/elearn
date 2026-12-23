"""Stage-level tests: equations/figures, verification flags, study validation, Gemini adapter, local provider."""
import json
import subprocess
import sys
from datetime import UTC, datetime
from types import SimpleNamespace

import pytest

from app.llm.adapter import InvalidOutput, QuotaExhausted, UpstreamUnavailable, cache_scope
from app.llm.fake import FakeProvider
from app.llm.gemini import GeminiProvider
from app.llm.local import LocalModelMissing, LocalProvider
from app.llm.schemas import OcrOut, TranslateOut
from app.stages.flags import FlagBook
from app.stages.study import fallback_mindmap
from app.stages.verify import check_locked_terms, check_numbers, run_verify
from app.util.contracts import errors_for
from tests.conftest import (
    ROOT,
    approve,
    assert_problem,
    build_request,
    draft_request,
    make_draft,
    make_pdf,
    make_settings,
    running,
    upload,
    wait_job,
)
from tests.test_flow import validate_zip

EQ = "6CO2 + 6H2O = C6H12O6 + 6O2"


def test_equation_detection_rules():
    from app.stages.extract import looks_like_equation
    assert looks_like_equation("6CO2 + 6H2O \u2192 C6H12O6 + 6O2") and looks_like_equation("x = 5")
    assert not looks_like_equation("The sum is 5 = 2 + 3 and that is all.")
    assert not looks_like_equation("Plants make food using sunlight.") and not looks_like_equation("")


def test_pdf_with_equation_and_figure_becomes_structured_content(tmp_path):
    pdf = make_pdf([[("Photosynthesis basics", 18.0), ("Plants make food from light. The overall reaction is shown below.", 11.0),
                     (EQ, 11.0), ("Figure 1: Gas exchange in a leaf.", 11.0)]], images={0: (56, 300, 236, 435)})
    with running(tmp_path / "d") as c:
        draft = make_draft(c, pdf=pdf, locked=False)
        content = draft["content"]
        kinds = [p["kind"] for p in content["paragraphs"]]
        assert kinds[:3] == ["heading", "text", "equation"] and "figure" in kinds
        eq_par = next(p for p in content["paragraphs"] if p["kind"] == "equation")
        eq = next(e for e in content["equations"] if e["id"] == eq_par["equationId"])
        assert eq["latex"] == EQ and eq["spoken"] and eq["mathml"].startswith("<math>")
        fig_par = next(p for p in content["paragraphs"] if p["kind"] == "figure")
        fig = next(f for f in content["figures"] if f["id"] == fig_par["figureId"])
        assert fig["file"] == "media/figure-1.png" and len(fig["alt"]) <= 125 and fig["longDescription"]
        assert fig_par["sentences"][0]["source"].startswith("Figure 1")
        assert eq_par["sentences"][0]["standard"] == EQ  # symbols are copied, never translated
        assert errors_for("draft.schema.json", draft) == []
        done = wait_job(c, c.post("/v1/jobs", json=build_request(approve(draft), key="figure-build")).json()["jobId"])
        assert done["status"] == "succeeded", done
        validate_zip(c.get(done["result"]["artifactUrl"]).content, tmp_path)


def test_build_with_figures_needs_the_draft_media(tmp_path):
    golden = {k: json.loads((ROOT / f"contracts/fixtures/golden-pack-v1/{k}.json").read_text(encoding="utf-8"))
              for k in ("content", "glossary", "study", "mindmap", "qa")}
    draft = {"schemaVersion": "1.0", "draftId": "golden-draft", "chapterId": "how-plants-make-food", "revision": 1, **golden,
             "flags": [], "review": {"status": "approved", "approvedBy": "T", "approvedAt": "2026-12-06T10:30:00Z"}}
    with running(tmp_path / "d") as c:
        body = assert_problem(c.post("/v1/jobs", json=build_request(draft)), 422, "validation_failed")
        assert "media" in body["detail"]
        media = c.app_ref.state.store.draft_media_dir("golden-draft")
        media.mkdir(parents=True)
        (media / "leaf-gas-exchange.svg").write_bytes((ROOT / "contracts/fixtures/golden-pack-v1/media/leaf-gas-exchange.svg").read_bytes())
        done = wait_job(c, c.post("/v1/jobs", json=build_request(draft)).json()["jobId"])
        assert done["status"] == "succeeded", done
        validate_zip(c.get(done["result"]["artifactUrl"]).content, tmp_path)


def _content(sentences):
    return {"paragraphs": [{"id": "p001", "kind": "text", "sentences": [
        {"id": f"p001.s{i:02d}", "source": s, "standard": std, "simple": std, "status": "draft", "confidence": 0.9}
        for i, (s, std) in enumerate(sentences, start=1)]}]}


def test_verify_flags_numbers_units_formulae_and_locked_terms():
    content = _content([("Add 5 g of salt.", "6 g नमक डालें।"), ("Water is H2O.", "पानी जल है।"),
                        ("Photosynthesis happens in leaves.", "यह पत्तियों में होता है।"), ("It is 3 cm.", "यह 3 cm है।")])
    glossary = {"terms": [{"id": "photosynthesis", "en": "photosynthesis", "localized": "प्रकाश संश्लेषण", "status": "locked"}]}
    flags = FlagBook()
    check_numbers(content, flags)
    check_locked_terms(content, glossary, flags)
    kinds = [(f["kind"], f["sentenceId"]) for f in flags.flags]
    assert ("number_mismatch", "p001.s01") in kinds and ("number_mismatch", "p001.s02") in kinds
    assert ("term_not_locked", "p001.s03") in kinds and not any(s == "p001.s04" for _, s in kinds)
    sentences = content["paragraphs"][0]["sentences"]
    assert [s["status"] for s in sentences] == ["flagged", "flagged", "flagged", "draft"]
    assert all(s["confidence"] < 0.9 for s in sentences[:3])
    ids = [f["id"] for f in flags.flags]
    assert len(ids) == len(set(ids)) and all(f["message"] for f in flags.flags)


class BadBackTranslation(FakeProvider):
    def _task_backtranslate(self, data, lang, paras):
        return {"items": [{"id": i["id"], "backTranslation": "?", "meaningPreserved": False, "issue": "a fact was dropped"}
                          for i in data["items"]]}


def test_back_translation_difference_flags_the_sentence(tmp_path):
    content = _content([("Plants make food.", "पौधे भोजन बनाते हैं।")])
    flags = FlagBook()
    run_verify(BadBackTranslation(make_settings(tmp_path)), "hi", content, {"terms": []}, {"equations": []}, flags)
    assert flags.flags[0]["kind"] == "back_translation_diff" and "a fact was dropped" in flags.flags[0]["message"]
    assert content["paragraphs"][0]["sentences"][0]["status"] == "flagged"


class BrokenStudy(FakeProvider):
    """Returns invalid study pieces: bad citations, answer-leaking feedback, a broken mind map, one Q&A item."""

    def _task_quiz(self, data, lang, paras):
        good = super()._task_quiz(data, lang, paras)["questions"][0]
        bad_cite = dict(good, id="bad-cite", paragraphIds=["p999"])
        leak = json.loads(json.dumps(good)) | {"id": "leaky"}
        correct = next(o["text"] for o in leak["options"] if o["id"] == leak["correctOptionId"])
        next(o for o in leak["options"] if o["id"] != leak["correctOptionId"])["ifChosen"] = f"No, it is: {correct}"
        return {"questions": [good, bad_cite, leak]}

    def _task_mindmap(self, data, lang, paras):
        return {"nodes": [{"id": "root", "parentId": None, "depth": 0, "label": "x", "paragraphIds": ["p999"]}]}

    def _task_qa(self, data, lang, paras):
        return {"items": [{"id": "only", "questions": ["a?", "b?"], "answer": "x", "paragraphIds": ["p001"]}]}


def test_invalid_study_pieces_are_dropped_with_flags_and_fallbacks(tmp_path):
    with running(tmp_path / "d", provider=BrokenStudy(make_settings(tmp_path / "d"))) as c:
        draft = make_draft(c)
    assert errors_for("draft.schema.json", draft) == []
    quiz_ids = [q["id"] for q in draft["study"]["quiz"]]
    assert quiz_ids == ["quiz-p001"] and len(draft["qa"]["items"]) >= 2
    messages = " | ".join(f["message"] for f in draft["flags"])
    assert "bad-cite" in messages and "leaky" in messages and "mind map" in messages
    assert {f["kind"] for f in draft["flags"]} >= {"missing_citation"}
    chunks = [n for n in draft["mindmap"]["nodes"] if n["depth"] == 1]
    assert len(chunks) in (4, 5) and all(n["paragraphIds"] for n in draft["mindmap"]["nodes"])
    approved = approve(draft)
    with running(tmp_path / "d") as c2:  # the same data folder: the draft's page pictures are there
        done = wait_job(c2, c2.post("/v1/jobs", json=build_request(approved)).json()["jobId"])
        assert done["status"] == "succeeded"


def test_fallback_mindmap_shape():
    content = {"paragraphs": [{"id": f"p{n:03d}", "kind": "text", "sentences": [{"standard": f"text {n}"}]} for n in range(1, 4)]}
    nodes = fallback_mindmap(content, "Title")
    assert nodes[0]["depth"] == 0 and sum(1 for n in nodes if n["depth"] == 1) == 4 and all(n["label"] for n in nodes)


def test_figure_description_that_reveals_a_quiz_answer_is_flagged(tmp_path):
    from app.stages.study import check_figure_leaks
    content = {"paragraphs": [{"id": "p001", "kind": "figure", "figureId": "fig", "sentences": []}],
               "figures": [{"id": "fig", "file": "media/fig.png", "alt": "a", "longDescription": "The leaf takes in carbon dioxide."}]}
    quiz = [{"id": "q1", "stem": "What gas?", "correctOptionId": "a", "options": [{"id": "a", "text": "carbon dioxide"}, {"id": "b", "text": "x", "ifChosen": "y"}]}]
    flags = FlagBook()
    check_figure_leaks(FakeProvider(make_settings(tmp_path)), "hi", content, quiz, flags)
    assert flags.flags and flags.flags[0]["paragraphId"] == "p001" and "q1" in flags.flags[0]["message"]


def test_local_provider_reports_missing_models_and_fails_clearly(tmp_path):
    provider = LocalProvider(make_settings(tmp_path, LLM_PROVIDER="local"))
    assert provider.confidence_cap == 0.7 and all(v.startswith(("not installed", "not implemented")) for v in provider.status().values())
    with pytest.raises(LocalModelMissing, match="local model not installed"):
        provider.generate_json(task="translate", tier="bulk", system="s", prompt="p", schema=TranslateOut)
    with pytest.raises(UpstreamUnavailable):
        provider.tts("x", language="hi")
    with pytest.raises(UpstreamUnavailable):
        provider.embed(["x"], kind="document")


def test_local_provider_job_fails_with_upstream_unavailable_and_benchmark_runs(tmp_path):
    from app.llm.local import LocalProvider as P
    settings = make_settings(tmp_path / "d", LLM_PROVIDER="local")
    with running(tmp_path / "d", provider=P(settings)) as c:
        src = upload(c, b"# Plants\n\nPlants make food.".replace(b"\n\n", b"\n\n"), "n.txt", "text/plain")
        done = wait_job(c, c.post("/v1/jobs", json=draft_request(src["sourceId"], locked=False)).json()["jobId"])
        assert done["status"] == "failed" and done["error"]["code"] == "upstream_unavailable"
        assert "local model not installed" in done["error"]["detail"]
    run = subprocess.run([sys.executable, str(ROOT / "services/pipeline/tools-local/benchmark.py")], capture_output=True, text=True,
                         env={**__import__("os").environ, "LLM_PROVIDER": "local", "DATA_DIR": str(tmp_path / "b")})
    assert run.returncode == 0 and run.stdout.count("not installed") >= 3, run.stdout + run.stderr


# ---- Gemini adapter against a stub client (no network) ------------------------------------------
class ApiError(Exception):
    def __init__(self, code):
        super().__init__(f"api error {code}")
        self.code = code


class StubModels:
    def __init__(self, script):
        self.script, self.calls = list(script), 0

    def generate_content(self, model, contents, config):
        self.calls += 1
        step = self.script.pop(0) if len(self.script) > 1 else self.script[0]
        if isinstance(step, Exception):
            raise step
        return step

    def embed_content(self, model, contents, config):
        self.calls += 1
        return SimpleNamespace(embeddings=[SimpleNamespace(values=[3.0] + [0.0] * 767) for _ in contents])


def gemini(tmp_path, script, **env):
    sleeps: list[float] = []
    provider = GeminiProvider(make_settings(tmp_path, LLM_PROVIDER="gemini", **env), client=SimpleNamespace(models=StubModels(script)),
                              sleep=sleeps.append)
    provider.sleeps = sleeps
    return provider


def reply(text):
    return SimpleNamespace(text=text)


def ask(provider, prompt="p"):
    return provider.generate_json(task="ocr_page", tier="hard", system="s", prompt=prompt, schema=OcrOut)


def test_gemini_returns_validated_output_and_counts_requests(tmp_path):
    p = gemini(tmp_path, [reply('{"text":"hi"}')])
    assert ask(p).text == "hi" and p.usage()["requestsToday"] == 1 and p.models_used() == ["gemini-3.5-flash"]


def test_gemini_429_waits_then_raises_quota_exhausted(tmp_path):
    p = gemini(tmp_path, [ApiError(429)])
    with pytest.raises(QuotaExhausted) as info:
        ask(p)
    assert p.sleeps == [20.0, 20.0] and info.value.retry_at > datetime.now(UTC)
    assert p.usage()["paused"] is True and p.usage()["resumesAt"]
    p.release_pause()
    assert p.usage()["paused"] is False


def test_gemini_recovers_from_a_single_429_and_retries_5xx_with_backoff(tmp_path):
    p = gemini(tmp_path, [ApiError(429), reply('{"text":"ok"}')])
    assert ask(p).text == "ok" and p.sleeps == [20.0]
    q = gemini(tmp_path / "q", [ApiError(503), ApiError(500), reply('{"text":"ok"}')])
    assert ask(q).text == "ok" and len(q.sleeps) == 2 and 0.5 <= q.sleeps[0] < 0.8 and 1.0 <= q.sleeps[1] < 1.3
    r = gemini(tmp_path / "r", [ApiError(503)])
    with pytest.raises(UpstreamUnavailable):
        ask(r)
    assert len(r.sleeps) == 3


def test_gemini_daily_budget_raises_quota_exhausted_before_calling(tmp_path):
    p = gemini(tmp_path, [reply('{"text":"a"}')], DAILY_REQUEST_BUDGET=1)
    ask(p, "one")
    with pytest.raises(QuotaExhausted):
        ask(p, "two")
    assert p._client.models.calls == 1


def test_gemini_repairs_once_then_gives_up(tmp_path):
    p = gemini(tmp_path, [reply("not json"), reply('{"text":"fixed"}')])
    assert ask(p).text == "fixed" and p._client.models.calls == 2
    q = gemini(tmp_path / "q", [reply("bad"), reply("still bad")])
    with pytest.raises(InvalidOutput):
        ask(q)
    assert q._client.models.calls == 2


def test_disk_cache_makes_a_rerun_free(tmp_path):
    p = gemini(tmp_path, [reply('{"text":"cached"}')])
    with cache_scope(tmp_path / "cache"):
        assert ask(p).text == "cached"
        assert ask(p).text == "cached"
        assert ask(p, "different prompt").text == "cached"
    assert p._client.models.calls == 2 and p.usage()["requestsToday"] == 2


def test_gemini_embeddings_are_768_and_normalised_and_tts_returns_wav(tmp_path):
    p = gemini(tmp_path, [reply("x")])
    vec = p.embed(["a", "b"], kind="document")
    assert len(vec) == 2 and len(vec[0]) == 768 and abs(sum(v * v for v in vec[0]) - 1) < 1e-9
    audio = SimpleNamespace(candidates=[SimpleNamespace(content=SimpleNamespace(parts=[SimpleNamespace(inline_data=SimpleNamespace(data=b"\x00\x00" * 2400))]))])
    q = gemini(tmp_path / "q", [audio])
    assert q.tts("namaste", language="hi")[:4] == b"RIFF"


def test_missing_key_is_upstream_unavailable_not_a_crash(tmp_path):
    p = GeminiProvider(make_settings(tmp_path, LLM_PROVIDER="gemini"))
    with pytest.raises(UpstreamUnavailable):
        ask(p)


def test_fake_provider_is_deterministic_and_embeddings_are_unit_vectors(tmp_path):
    p = FakeProvider(make_settings(tmp_path))
    a, b = p.embed(["same"], kind="document")[0], p.embed(["same"], kind="query")[0]
    assert a == b and len(a) == 768 and abs(sum(v * v for v in a) - 1) < 1e-4
    assert p.tts("x", language="hi")[:4] == b"RIFF"
