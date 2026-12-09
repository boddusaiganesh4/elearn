"""Per-job context: paths, checkpoints, progress, cancellation."""
from collections.abc import Callable
from pathlib import Path
from typing import Any

from app.config import Settings
from app.errors import PROBLEM_TYPES
from app.jobs.store import Store, read_json, write_json
from app.llm.adapter import LlmProvider


class JobCancelled(Exception):
    pass


class JobFailure(Exception):
    """A job failure with a Problem code from Ref 03 (never a stack trace)."""

    def __init__(self, code: str, detail: str, errors: list[dict] | None = None):
        super().__init__(detail)
        assert code in PROBLEM_TYPES
        self.code, self.detail, self.errors = code, detail, errors


class JobContext:
    def __init__(self, job: dict, settings: Settings, store: Store, provider: LlmProvider):
        self.job_id: str = job["job_id"]
        self.request: dict = job["request"]
        self.kind: str = job["kind"]
        self.settings, self.store, self.provider = settings, store, provider
        self.dir: Path = store.job_dir(self.job_id)
        self.dir.mkdir(parents=True, exist_ok=True)

    def check_cancel(self) -> None:
        if self.store.cancel_requested(self.job_id):
            raise JobCancelled()

    def progress(self, stage: str, percent: int) -> None:
        self.check_cancel()
        self.store.update(self.job_id, stage=stage, percent=percent)

    def ticker(self, stage: str, start: int, end: int) -> Callable[[float], None]:
        """Return tick(fraction) mapping 0..1 to the percent range [start, end] (monotonic)."""
        return lambda f: self.progress(stage, start + int((end - start) * max(0.0, min(1.0, f))))

    def stage(self, name: str, compute: Callable[[], Any]) -> Any:
        """Checkpoint: reuse stage-<name>.json when present, otherwise compute and save it."""
        path = self.dir / f"stage-{name}.json"
        saved = read_json(path)
        if saved is not None:
            return saved
        self.check_cancel()
        value = compute()
        write_json(path, value)
        return value
