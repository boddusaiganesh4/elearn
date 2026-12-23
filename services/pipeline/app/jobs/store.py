"""SQLite job table plus the file layout from Ref 02 section 6 (under DATA_DIR)."""
import json
import os
import re
import sqlite3
import tempfile
from pathlib import Path
from typing import Any

from app.util.timeutil import now_iso
from app.util.ulid import new_ulid

SCHEMA = """
CREATE TABLE IF NOT EXISTS jobs (
  job_id TEXT PRIMARY KEY, idempotency_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL,
  status TEXT NOT NULL, stage TEXT NOT NULL, percent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, error_json TEXT, resumes_at TEXT,
  result_json TEXT, request_json TEXT NOT NULL, cancel_requested INTEGER NOT NULL DEFAULT 0
);
"""
_SAFE_ID = re.compile(r"^[A-Za-z0-9-]{1,80}$")


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-")
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def write_json(path: Path, obj: Any) -> None:
    atomic_write(path, json.dumps(obj, ensure_ascii=False, indent=2).encode("utf-8"))


def read_json(path: Path) -> Any | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


class Store:
    def __init__(self, data_dir: Path):
        self.root = data_dir
        for sub in ("sources", "jobs", "drafts", "artifacts"):
            (data_dir / sub).mkdir(parents=True, exist_ok=True)
        self.db_path = data_dir / "jobs.sqlite3"
        with self._conn() as c:
            c.executescript(SCHEMA)

    def _conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=30, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        return conn

    # ---- paths -------------------------------------------------------------
    @staticmethod
    def safe_id(value: str) -> bool:
        return bool(_SAFE_ID.match(value))

    def source_dir(self, source_id: str) -> Path:
        return self.root / "sources" / source_id

    def job_dir(self, job_id: str) -> Path:
        return self.root / "jobs" / job_id

    def draft_path(self, draft_id: str) -> Path:
        return self.root / "drafts" / f"{draft_id}.json"

    def draft_pages_path(self, draft_id: str) -> Path:
        return self.root / "drafts" / f"{draft_id}.pages.json"

    def draft_media_dir(self, draft_id: str) -> Path:
        return self.root / "drafts" / f"{draft_id}.media"

    def artifact_path(self, job_id: str) -> Path:
        return self.root / "artifacts" / f"{job_id}.zip"

    # ---- jobs ----------------------------------------------------------------
    def create_job(self, kind: str, key: str, request: dict) -> tuple[dict, bool]:
        """Return (job, created). A repeated idempotency key returns the existing job."""
        now, job_id = now_iso(), new_ulid()
        stage = "extract" if kind == "draft" else "audio"
        try:
            with self._conn() as c:
                c.execute(
                    "INSERT INTO jobs (job_id, idempotency_key, kind, status, stage, percent, created_at, updated_at,"
                    " request_json) VALUES (?,?,?,?,?,?,?,?,?)",
                    (job_id, key, kind, "queued", stage, 0, now, now, json.dumps(request, ensure_ascii=False)),
                )
        except sqlite3.IntegrityError:
            with self._conn() as c:
                row = c.execute("SELECT * FROM jobs WHERE idempotency_key=?", (key,)).fetchone()
            return self._row(row), False
        job = self.get(job_id)
        assert job is not None
        return job, True

    def by_key(self, key: str) -> dict | None:
        with self._conn() as c:
            row = c.execute("SELECT * FROM jobs WHERE idempotency_key=?", (key,)).fetchone()
        return self._row(row) if row else None

    @staticmethod
    def _row(row: sqlite3.Row) -> dict:
        d = dict(row)
        for k in ("error_json", "result_json", "request_json"):
            d[k[:-5]] = json.loads(d.pop(k)) if d.get(k) else None
        return d

    def get(self, job_id: str) -> dict | None:
        with self._conn() as c:
            row = c.execute("SELECT * FROM jobs WHERE job_id=?", (job_id,)).fetchone()
        return self._row(row) if row else None

    def update(self, job_id: str, *, status: str | None = None, stage: str | None = None, percent: int | None = None,
               error: dict | None = None, resumes_at: str | None = None, result: dict | None = None,
               clear_resumes_at: bool = False, clear_error: bool = False) -> None:
        sets, args = ["updated_at=?"], [now_iso()]
        if status is not None:
            sets.append("status=?"); args.append(status)
        if stage is not None:
            sets.append("stage=?"); args.append(stage)
        if percent is not None:
            sets.append("percent=MAX(percent, ?)"); args.append(min(100, percent))
        if error is not None:
            sets.append("error_json=?"); args.append(json.dumps(error, ensure_ascii=False))
        if clear_error:
            sets.append("error_json=NULL")
        if resumes_at is not None:
            sets.append("resumes_at=?"); args.append(resumes_at)
        if clear_resumes_at:
            sets.append("resumes_at=NULL")
        if result is not None:
            sets.append("result_json=?"); args.append(json.dumps(result))
        with self._conn() as c:
            c.execute(f"UPDATE jobs SET {', '.join(sets)} WHERE job_id=?", (*args, job_id))

    def counts_by_status(self) -> dict[str, int]:
        with self._conn() as c:
            return {r[0]: int(r[1]) for r in c.execute("SELECT status, COUNT(*) FROM jobs GROUP BY status")}

    def claim_next(self) -> dict | None:
        """Atomically move the oldest queued job to running (FIFO)."""
        with self._conn() as c:
            c.execute("BEGIN IMMEDIATE")
            row = c.execute("SELECT job_id FROM jobs WHERE status='queued' ORDER BY created_at, job_id LIMIT 1").fetchone()
            if not row:
                c.execute("COMMIT")
                return None
            c.execute("UPDATE jobs SET status='running', updated_at=? WHERE job_id=?", (now_iso(), row["job_id"]))
            c.execute("COMMIT")
        return self.get(row["job_id"])

    def request_cancel(self, job_id: str) -> dict | None:
        job = self.get(job_id)
        if not job:
            return None
        if job["status"] in ("queued", "paused_quota"):
            self.update(job_id, status="cancelled", clear_resumes_at=True)
        elif job["status"] == "running":
            with self._conn() as c:
                c.execute("UPDATE jobs SET cancel_requested=1, updated_at=? WHERE job_id=?", (now_iso(), job_id))
        return self.get(job_id)

    def cancel_requested(self, job_id: str) -> bool:
        with self._conn() as c:
            row = c.execute("SELECT cancel_requested FROM jobs WHERE job_id=?", (job_id,)).fetchone()
        return bool(row and row["cancel_requested"])

    def paused_due(self, now: str) -> list[dict]:
        with self._conn() as c:
            rows = c.execute("SELECT * FROM jobs WHERE status='paused_quota' AND resumes_at<=?", (now,)).fetchall()
        return [self._row(r) for r in rows]

    def requeue_running(self) -> int:
        """Restart safety: jobs left running go back to queued and resume from their checkpoints."""
        with self._conn() as c:
            cur = c.execute("UPDATE jobs SET status='queued', updated_at=? WHERE status='running'", (now_iso(),))
        return cur.rowcount

    def to_api(self, job: dict) -> dict:
        out = {k: job[k] for k in ("kind", "status", "stage", "percent")}
        out.update(jobId=job["job_id"], createdAt=job["created_at"], updatedAt=job["updated_at"])
        if job.get("error"):
            out["error"] = job["error"]
        if job.get("resumes_at") and job["status"] == "paused_quota":
            out["resumesAt"] = job["resumes_at"]
        if job.get("result"):
            out["result"] = job["result"]
        return out
