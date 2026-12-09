"""Single worker thread (FIFO) plus a scheduler thread that resumes jobs paused by quota."""
import logging
import threading

from app.config import Settings
from app.errors import problem_body
from app.jobs.build_job import run_build
from app.jobs.context import JobCancelled, JobContext, JobFailure
from app.jobs.draft_job import run_draft
from app.jobs.store import Store
from app.llm.adapter import InvalidOutput, LlmProvider, QuotaExhausted, UpstreamUnavailable, cache_scope
from app.util.timeutil import iso, now_iso

log = logging.getLogger("alp.runner")


class Runner:
    def __init__(self, settings: Settings, store: Store, provider: LlmProvider, tick_seconds: float = 0.5):
        self.settings, self.store, self.provider = settings, store, provider
        self.tick_seconds = tick_seconds
        self._stop = threading.Event()
        self._wake = threading.Event()
        self._threads: list[threading.Thread] = []

    def start(self) -> None:
        requeued = self.store.requeue_running()
        if requeued:
            log.info("requeued jobs left running by a previous process", extra={"count": requeued})
        self._stop.clear()
        self._threads = [threading.Thread(target=self._worker, name="pipeline-worker", daemon=True),
                         threading.Thread(target=self._scheduler, name="pipeline-scheduler", daemon=True)]
        for t in self._threads:
            t.start()

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        for t in self._threads:
            t.join(timeout=5)

    def wake(self) -> None:
        self._wake.set()

    # ---- threads -----------------------------------------------------------------
    def _worker(self) -> None:
        while not self._stop.is_set():
            job = self.store.claim_next()
            if job is None:
                self._wake.wait(self.tick_seconds)
                self._wake.clear()
                continue
            self.run_job(job)

    def _scheduler(self) -> None:
        while not self._stop.wait(self.tick_seconds):
            due = self.store.paused_due(now_iso())
            if due:
                self.provider.release_pause()
                for job in due:
                    self.store.update(job["job_id"], status="queued", clear_resumes_at=True)
                    log.info("resuming job after quota pause", extra={"jobId": job["job_id"]})
                self.wake()

    # ---- one job -------------------------------------------------------------------
    def run_job(self, job: dict) -> None:
        ctx = JobContext(job, self.settings, self.store, self.provider)
        job_id = job["job_id"]
        try:
            with cache_scope(ctx.dir / "llm-cache"):
                (run_draft if job["kind"] == "draft" else run_build)(ctx)
        except JobCancelled:
            self.store.update(job_id, status="cancelled", clear_resumes_at=True)
        except QuotaExhausted as q:
            self.store.update(job_id, status="paused_quota", resumes_at=iso(q.retry_at))
            log.warning("job paused: LLM quota exhausted", extra={"jobId": job_id, "resumesAt": iso(q.retry_at)})
        except JobFailure as f:
            self._fail(job_id, f.code, f.detail, f.errors)
        except UpstreamUnavailable as e:
            self._fail(job_id, "upstream_unavailable", str(e) or "the AI provider is unavailable")
        except InvalidOutput as e:
            self._fail(job_id, "schema_mismatch", f"the AI output stayed invalid after one repair: {e}")
        except Exception:  # noqa: BLE001  never leak a stack trace to the client; log it for operators
            log.exception("job crashed", extra={"jobId": job_id})
            self._fail(job_id, "internal_error", "the job failed unexpectedly; see the service log")

    def _fail(self, job_id: str, code: str, detail: str, errors: list[dict] | None = None) -> None:
        log.error("job failed", extra={"jobId": job_id, "code": code})
        self.store.update(job_id, status="failed", error=problem_body(code, detail, errors=errors))
