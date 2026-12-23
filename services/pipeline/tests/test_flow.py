"""Integration: PDF -> draft -> approve -> build -> validate_pack --strict; quota pause/resume; restart; cancel."""
import io
import json
import subprocess
import sys
import time
import zipfile

import pytest

from app.llm.adapter import QuotaExhausted
from app.llm.fake import FakeProvider
from app.stages.english import missing_keys
from tests.conftest import (
    HI_PHOTO,
    SAMPLE_PDF,
    approve,
    build_request,
    draft_request,
    make_draft,
    make_pdf,
    make_settings,
    repo_root,
    running,
    upload,
    wait_job,
)

VALIDATE = repo_root() / "tools" / "validate_pack.py"


def validate_zip(data: bytes, tmp_path) -> str:
    out = tmp_path / "unzipped"
    zipfile.ZipFile(io.BytesIO(data)).extractall(out)
    run = subprocess.run([sys.executable, str(VALIDATE), str(out), "--strict"], capture_output=True, text=True)
    assert run.returncode == 0, run.stdout + run.stderr
    return run.stdout


def test_end_to_end_sample_pdf_to_strict_valid_pack(tmp_path):
    started = time.time()
    with running(tmp_path / "d") as c:
        draft = make_draft(c)
        ids = [s["id"] for p in draft["content"]["paragraphs"] for s in p["sentences"]]
        assert ids == ["p001.s01", "p002.s01", "p002.s02", "p003.s01", "p003.s02", "p004.s01", "p005.s01"]
        locked = [t for t in draft["glossary"]["terms"] if t["status"] == "locked"]
        assert locked == [t for t in locked if t["localized"] == HI_PHOTO and t["id"] == "photosynthesis"]
        assert "[[photosynthesis|" in draft["content"]["paragraphs"][1]["sentences"][1]["standard"]
        approved = approve(draft)
        job = c.post("/v1/jobs", json=build_request(approved, version=3)).json()
        done = wait_job(c, job["jobId"])
        assert done["status"] == "succeeded", done
        data = c.get(done["result"]["artifactUrl"]).content
        out = validate_zip(data, tmp_path)
        assert "0 error(s), 0 warning(s)" in out
        zf = zipfile.ZipFile(io.BytesIO(data))
        manifest = json.loads(zf.read("manifest.json"))
        assert manifest["version"] == 3 and manifest["review"]["approvedBy"] == "Mrs Lakshmi"
        assert manifest["license"] == {"name": "CC BY 4.0", "redistributable": True}
        assert manifest["generator"]["models"] == ["fake-embed", "fake-tts"]
        roles = {f["path"]: f["role"] for f in manifest["files"]}
        assert roles["embeddings.json"] == "server" and roles["content.json"] == "client"
        client_total = sum(f["bytes"] for f in manifest["files"] if f["role"] == "client") + len(zf.read("manifest.json"))
        assert done["result"]["clientBytes"] == client_total
        # the build never alters approved text: files equal the approved draft objects
        for part in ("content", "glossary", "study", "mindmap", "qa"):
            assert json.loads(zf.read(f"{part}.json")) == approved[part]
        durations = {t["durationMs"] for t in json.loads(zf.read("audio.json"))["tracks"]}
        assert durations and all(d > 0 for d in durations)
    assert time.time() - started < 120


def test_draft_carries_english_versions_matched_by_id(tmp_path):
    with running(tmp_path / "d") as c:
        draft = make_draft(c)
        en = draft["english"]
        assert en["summary"]["text"].startswith("[en] ")
        assert [x["id"] for x in en["flashcards"]] == [x["id"] for x in draft["study"]["flashcards"]]
        assert [x["id"] for x in en["qa"]] == [x["id"] for x in draft["qa"]["items"]]
        for q, e in zip(draft["study"]["quiz"], en["quiz"], strict=True):
            assert [o["id"] for o in e["options"]] == [o["id"] for o in q["options"]]
            assert "[[" not in e["stem"] and "correctOptionId" not in e
        assert {g["id"] for g in en["glossary"]} <= {g["id"] for g in draft["glossary"]["terms"]}
        assert [x["id"] for x in en["mindmap"]] == [n["id"] for n in draft["mindmap"]["nodes"]]
        assert missing_keys(draft) == []


def built_parts(c, approved, **kw):
    done = wait_job(c, c.post("/v1/jobs", json=build_request(approved, **kw)).json()["jobId"])
    assert done["status"] == "succeeded", done
    with zipfile.ZipFile(io.BytesIO(c.get(done["result"]["artifactUrl"]).content)) as zf:
        return {p: json.loads(zf.read(f"{p}.json")) for p in ("content", "glossary", "study", "mindmap", "qa")}


def test_pack_carries_english_only_when_the_teacher_checked_it(tmp_path):
    with running(tmp_path / "d") as c:
        approved = approve(make_draft(c))
        unchecked = built_parts(c, approved, version=3)
        assert not any("english" in part for part in unchecked.values())

        approved["english"]["checked"] = True
        parts = built_parts(c, approved, version=4, key="build-key-0002")
        assert all("english" in part for part in parts.values())
        sentences = [s for p in parts["content"]["paragraphs"] if p["kind"] != "equation" for s in p["sentences"]]
        assert all(s["sourceSimple"].startswith("[en-simple] ") for s in sentences)

        approved["english"]["stale"] = ["summary"]  # the text changed after the check
        assert not any("english" in part for part in built_parts(c, approved, version=5, key="build-key-0003").values())


def test_english_update_makes_only_what_is_missing_or_out_of_date(tmp_path):
    with running(tmp_path / "d") as c:
        draft = make_draft(c)
        first, second = draft["study"]["flashcards"][:2]
        english = draft["english"]
        english["flashcards"] = [e | {"front": "my own words"} for e in english["flashcards"] if e["id"] != second["id"]]
        english["stale"] = [f"flashcards:{first['id']}"]
        english["checked"] = True
        r = c.post(f"/v1/drafts/{draft['draftId']}/english", json={"draft": draft})
        assert r.status_code == 200, r.text
        assert sorted(r.json()["made"]) == sorted([f"flashcards:{first['id']}", f"flashcards:{second['id']}"])
        after = r.json()["draft"]["english"]
        assert "stale" not in after and "checked" not in after
        fronts = {e["id"]: e["front"] for e in after["flashcards"]}
        assert list(fronts) == [card["id"] for card in draft["study"]["flashcards"]]
        assert fronts[first["id"]].startswith("[en] ") and fronts[second["id"]].startswith("[en] ")
        assert all(front == "my own words" for cid, front in fronts.items() if cid not in (first["id"], second["id"]))


def test_english_step_can_be_switched_off_and_never_fails_the_draft(tmp_path, monkeypatch):
    monkeypatch.setenv("ENGLISH_STUDY", "0")
    with running(tmp_path / "d") as c:
        assert "english" not in make_draft(c)


def test_quota_during_english_leaves_it_out_and_does_not_pause_the_draft(tmp_path, monkeypatch):
    real = FakeProvider.generate_json

    def no_quota_for_english(self, *, task, **kw):
        if task.startswith("english"):
            raise QuotaExhausted(self.retry_at_on_quota())
        return real(self, task=task, **kw)

    monkeypatch.setattr(FakeProvider, "generate_json", no_quota_for_english)
    with running(tmp_path / "d") as c:
        assert "english" not in make_draft(c)


def test_english_items_with_changed_shape_are_left_out():
    from app.llm.schemas import EnglishOut
    from app.stages import english
    study = {"summary": {"text": "टेक्स्ट"}, "flashcards": [{"id": "c1", "front": "a", "back": "b"}],
             "quiz": [{"id": "q1", "stem": "s", "hint": "h", "explanation": "e", "options": [{"id": "a", "text": "x"}, {"id": "b", "text": "y"}]}]}
    draft = {"content": {"targetLanguage": "hi", "paragraphs": []}, "study": study, "qa": {"items": []},
             "glossary": {"terms": []}, "mindmap": {"nodes": []}}
    bad = EnglishOut.model_validate({"flashcards": [{"id": "c1", "front": "A", "back": "B"}, {"id": "zzz", "front": "x", "back": "y"}],
                                     "quiz": [{"id": "q1", "stem": "S", "hint": "h", "explanation": "e", "options": [{"id": "b", "text": "Y"}, {"id": "a", "text": "X"}]}]})

    class Provider:
        def generate_json(self, **_kw):
            return bad
    out = english.generate_english(Provider(), draft)
    assert [c["id"] for c in out["flashcards"]] == ["c1"]  # the invented id is dropped
    assert "quiz" not in out  # options came back in another order: not trusted


def test_build_options_audio_levels_and_embeddings(tmp_path):
    with running(tmp_path / "d") as c:
        approved = approve(make_draft(c))
        body = build_request(approved, options={"audioLevels": ["simple"], "embeddings": False})
        done = wait_job(c, c.post("/v1/jobs", json=body).json()["jobId"])
        names = zipfile.ZipFile(io.BytesIO(c.get(done["result"]["artifactUrl"]).content)).namelist()
        assert not any(n.endswith(".standard.opus") for n in names) and "embeddings.json" not in names
        body2 = build_request(approved, key="build-key-0002", options={"audio": False})
        done2 = wait_job(c, c.post("/v1/jobs", json=body2).json()["jobId"])
        names2 = zipfile.ZipFile(io.BytesIO(c.get(done2["result"]["artifactUrl"]).content)).namelist()
        assert "audio.json" not in names2 and "embeddings.json" in names2


def test_ten_page_pdf_full_run_is_fast(tmp_path):
    para = ("Plants need sunlight, water and air to grow. The roots take in water from the soil. "
            "Leaves make food using sunlight. A green material called chlorophyll captures light energy.")
    pages = [[(f"Section {n}", 18.0), (para, 11.0), (para + " Each leaf has tiny holes called stomata.", 11.0)] for n in range(1, 11)]
    pdf = make_pdf(pages)
    started = time.time()
    with running(tmp_path / "d") as c:
        draft = make_draft(c, pdf=pdf, key="ten-page-key", locked=False)
        assert sum(len(p["sentences"]) for p in draft["content"]["paragraphs"]) > 60
        done = wait_job(c, c.post("/v1/jobs", json=build_request(approve(draft), key="ten-page-build")).json()["jobId"])
        assert done["status"] == "succeeded", done
        validate_zip(c.get(done["result"]["artifactUrl"]).content, tmp_path)
    assert time.time() - started < 120


def test_percent_is_monotonic_and_stages_advance(tmp_path):
    with running(tmp_path / "d") as c:
        src = upload(c, SAMPLE_PDF.read_bytes())
        job = c.post("/v1/jobs", json=draft_request(src["sourceId"])).json()
        seen, stages = [], []
        while True:
            j = c.get(f"/v1/jobs/{job['jobId']}").json()
            seen.append(j["percent"]); stages.append(j["stage"])
            if j["status"] in ("succeeded", "failed"):
                break
            time.sleep(0.005)
        assert seen == sorted(seen) and seen[-1] == 100
        order = ["extract", "pages", "ids", "translate", "verify", "generate", "done"]
        assert [order.index(s) for s in stages] == sorted(order.index(s) for s in stages)


def test_idempotency_for_draft_jobs(client):
    src = upload(client, SAMPLE_PDF.read_bytes())
    first = client.post("/v1/jobs", json=draft_request(src["sourceId"], key="same-key-123"))
    second = client.post("/v1/jobs", json=draft_request(src["sourceId"], key="same-key-123"))
    assert (first.status_code, second.status_code) == (202, 200)
    assert first.json()["jobId"] == second.json()["jobId"]


def _draft_ids(draft):
    return [s["id"] for p in draft["content"]["paragraphs"] for s in p["sentences"]]


def test_quota_pause_then_resume_without_duplicates_or_repeated_requests(tmp_path, monkeypatch):
    monkeypatch.setenv("ENGLISH_STUDY", "0")  # English is skipped, not paused for, when the quota runs out (below)
    with running(tmp_path / "ref") as c:
        reference = make_draft(c)
        reference_calls = c.app_ref.state.provider.total_calls
    assert reference_calls > 5
    with running(tmp_path / "quota", FAKE_QUOTA_AFTER=5) as c:
        src = upload(c, SAMPLE_PDF.read_bytes())
        job = c.post("/v1/jobs", json=draft_request(src["sourceId"])).json()
        paused = wait_job(c, job["jobId"], until=("paused_quota", "succeeded", "failed"))
        assert paused["status"] == "paused_quota" and paused["resumesAt"].endswith("Z")
        quota = c.get("/v1/quota").json()
        assert quota["paused"] is True and quota["resumesAt"]
        done = wait_job(c, job["jobId"])
        assert done["status"] == "succeeded", done
        draft = c.get(f"/v1/drafts/{done['result']['draftId']}").json()
        provider = c.app_ref.state.provider
        assert provider.total_calls == reference_calls  # cache hits: nothing was asked twice
        ids = _draft_ids(draft)
        assert ids == _draft_ids(reference) and len(ids) == len(set(ids))
        assert draft["content"] == reference["content"]
        assert c.get("/v1/quota").json()["paused"] is False


def test_quota_exhausted_exception_carries_retry_at(tmp_path):
    provider = FakeProvider(make_settings(tmp_path / "d", FAKE_QUOTA_AFTER=1))
    from app.llm.schemas import OcrOut
    provider.generate_json(task="ocr_page", tier="hard", system="s", prompt="DATA: {}", schema=OcrOut)
    with pytest.raises(QuotaExhausted) as info:
        provider.generate_json(task="ocr_page", tier="hard", system="s", prompt="DATA: {\"x\":1}", schema=OcrOut)
    assert info.value.retry_at.tzinfo is not None and provider.usage()["paused"] is True


class SimulatedCrash(BaseException):
    """Not an Exception, so the runner cannot catch it: the worker dies like a killed process."""


class CrashingProvider(FakeProvider):
    def __init__(self, settings, crash_after_tts: int):
        super().__init__(settings)
        self.crash_after_tts, self.tts_calls = crash_after_tts, 0

    def _tts(self, text, language):
        self.tts_calls += 1
        if self.tts_calls > self.crash_after_tts:
            raise SimulatedCrash()
        return super()._tts(text, language)


@pytest.mark.filterwarnings("ignore::pytest.PytestUnhandledThreadExceptionWarning")
def test_restart_mid_build_resumes_from_checkpoint(tmp_path):
    data = tmp_path / "d"
    with running(data) as c:
        approved = approve(make_draft(c))
    with running(data, provider=CrashingProvider(make_settings(data), crash_after_tts=5)) as c:
        job = c.post("/v1/jobs", json=build_request(approved, key="restart-build")).json()
        deadline = time.time() + 30
        while c.app_ref.state.provider.tts_calls <= 5 and time.time() < deadline:
            time.sleep(0.02)
        time.sleep(0.2)
        assert c.get(f"/v1/jobs/{job['jobId']}").json()["status"] == "running"  # left running, as after a kill
    audio_dir = data / "jobs" / job["jobId"] / "pack" / "audio"
    assert len(list(audio_dir.glob("*.opus"))) == 5
    with running(data) as c:
        done = wait_job(c, job["jobId"])
        assert done["status"] == "succeeded", done
        assert c.app_ref.state.provider.total_calls <= 9 + 1  # 14 sentence files, 5 already done, plus one embed request
        validate_zip(c.get(done["result"]["artifactUrl"]).content, tmp_path)


def test_cancel_queued_and_running_jobs(tmp_path):
    with running(tmp_path / "d") as c:
        src = upload(c, SAMPLE_PDF.read_bytes())
        c.app_ref.state.runner.stop()  # nothing consumes the queue, so the job stays queued
        job = c.post("/v1/jobs", json=draft_request(src["sourceId"])).json()
        assert c.post(f"/v1/jobs/{job['jobId']}/cancel").json()["status"] == "cancelled"
        # running: the flag is honoured at the next checkpoint
        job2 = c.post("/v1/jobs", json=draft_request(src["sourceId"], key="second-key-1")).json()
        c.app_ref.state.store.claim_next()
        assert c.post(f"/v1/jobs/{job2['jobId']}/cancel").json()["status"] == "running"
        c.app_ref.state.runner.run_job(c.app_ref.state.store.get(job2["jobId"]))
        assert c.get(f"/v1/jobs/{job2['jobId']}").json()["status"] == "cancelled"


def test_cancelled_paused_job_does_not_resume(tmp_path):
    with running(tmp_path / "d", FAKE_QUOTA_AFTER=2) as c:
        src = upload(c, SAMPLE_PDF.read_bytes())
        job = c.post("/v1/jobs", json=draft_request(src["sourceId"])).json()
        wait_job(c, job["jobId"], until=("paused_quota",))
        assert c.post(f"/v1/jobs/{job['jobId']}/cancel").json()["status"] == "cancelled"
        time.sleep(1.5)
        assert c.get(f"/v1/jobs/{job['jobId']}").json()["status"] == "cancelled"


def test_source_without_text_fails_the_job_clearly(client):
    src = upload(client, b"\x89PNG\r\n\x1a\n" + b"0" * 30, "scan.png", "image/png")
    job = client.post("/v1/jobs", json=draft_request(src["sourceId"])).json()
    done = wait_job(client, job["jobId"])
    assert done["status"] == "failed" and done["error"]["code"] == "validation_failed"


def test_second_build_reuses_cached_audio_with_identical_bytes(tmp_path):
    """A rebuild of the same sentences spends no TTS requests and gives byte-identical clips (small learner updates)."""
    with running(tmp_path / "d") as c:
        approved = approve(make_draft(c))
        first = wait_job(c, c.post("/v1/jobs", json=build_request(approved, key="build-key-0001", version=1)).json()["jobId"])
        assert first["status"] == "succeeded", first
        used = c.app.state.provider.usage()["requestsToday"]
        second = wait_job(c, c.post("/v1/jobs", json=build_request(approved, key="build-key-0002", version=2)).json()["jobId"])
        assert second["status"] == "succeeded", second
        a = zipfile.ZipFile(io.BytesIO(c.get(first["result"]["artifactUrl"]).content))
        b = zipfile.ZipFile(io.BytesIO(c.get(second["result"]["artifactUrl"]).content))
        clips = [n for n in a.namelist() if n.startswith("audio/") and n.endswith(".opus")]
        assert clips and all(a.read(n) == b.read(n) for n in clips)
        tts_calls_in_second = c.app.state.provider.usage()["requestsToday"] - used
        assert tts_calls_in_second <= 1, tts_calls_in_second  # only the embeddings request; no TTS
        assert json.loads(b.read("manifest.json"))["generator"]["models"] == ["fake-embed", "fake-tts"]
