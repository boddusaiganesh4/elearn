"""Stage embed: one 768-dimension L2-normalised vector per paragraph (standard text, markers removed)."""
from collections.abc import Callable
from pathlib import Path

from app.jobs.context import JobFailure
from app.jobs.store import read_json, write_json
from app.llm.adapter import LlmProvider
from app.util.numbers import strip_markers

BATCH = 50
DIMENSIONS = 768


def paragraph_texts(draft: dict) -> list[tuple[str, str]]:
    out = []
    for p in draft["content"]["paragraphs"]:
        text = " ".join(strip_markers(s["standard"]).strip() for s in p["sentences"] if s["standard"].strip())
        if text:
            out.append((p["id"], text))
    return out


def run_embeddings(provider: LlmProvider, draft: dict, pack_dir: Path, work_dir: Path, tick: Callable[[float], None]) -> None:
    checkpoint = work_dir / "stage-embed.json"
    done: dict[str, list[float]] = read_json(checkpoint) or {}
    items = paragraph_texts(draft)
    todo = [(pid, text) for pid, text in items if pid not in done]
    for start in range(0, len(todo), BATCH):
        batch = todo[start:start + BATCH]
        vectors = provider.embed([t for _, t in batch], kind="document")
        if len(vectors) != len(batch) or any(len(v) != DIMENSIONS for v in vectors):
            raise JobFailure("upstream_unavailable", f"the embedding model did not return {DIMENSIONS}-dimension vectors")
        done.update({pid: [round(x, 6) for x in vec] for (pid, _), vec in zip(batch, vectors, strict=True)})
        write_json(checkpoint, done)
        tick(min(1.0, (start + BATCH) / len(todo)))
    doc = {"schemaVersion": "1.0", "chapterId": draft["chapterId"], "model": provider.embed_model(), "dimensions": DIMENSIONS,
           "normalized": True, "vectors": [{"paragraphId": pid, "vector": done[pid]} for pid, _ in items]}
    write_json(pack_dir / "embeddings.json", doc)
