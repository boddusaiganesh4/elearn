"""Stage package: write the approved draft objects as pack files, copy media, manifest, zip, validate --strict."""
import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

from app.config import PIPELINE_VERSION
from app.jobs.context import JobFailure
from app.jobs.store import atomic_write
from app.stages.english import pack_parts
from app.stages.localize import pack_language
from app.stages.localize import publishable as language_publishable
from app.util.contracts import validate_pack_script
from app.util.hashing import content_hash, sha256_file
from app.util.nfc import nfc_deep
from app.util.timeutil import now_iso

PACK_PARTS = ("content", "glossary", "study", "mindmap", "qa")
ZIP_TIME = (2026, 1, 1, 0, 0, 0)


def dump_json(obj) -> bytes:
    return (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def _media_files(content: dict) -> list[str]:
    """Figure pictures and page pictures, in the order the content lists them."""
    return [f["file"] for f in content.get("figures", [])] + [p["image"] for p in content.get("pages", []) if p.get("image")]


def _copy_media(draft: dict, media_src: Path, pack_dir: Path) -> None:
    for file in _media_files(draft["content"]):
        name = Path(file).name
        source = media_src / name
        if not source.is_file():
            raise JobFailure("validation_failed", f"picture {file} is not available to the pipeline "
                                                  f"(media for draft {draft['draftId']} not found)")
        (pack_dir / "media").mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, pack_dir / "media" / name)


def media_missing(draft: dict, media_src: Path) -> list[dict]:
    return [{"path": "draft/content", "message": f"{file} is not available to the pipeline"}
            for file in _media_files(draft["content"]) if not (media_src / Path(file).name).is_file()]


def write_pack(pack_dir: Path, draft: dict, license_: dict, version: int, models: list[str], media_src: Path) -> dict:
    """Write pack files from the approved draft (nothing added, reordered or re-translated) and the manifest.

    English goes inside the same files, and only when the teacher checked all of it (app/stages/english.py).
    """
    pack_dir.mkdir(parents=True, exist_ok=True)
    for stale in pack_dir.rglob(".tmp-*"):
        stale.unlink()
    parts = pack_parts(draft)
    for part in PACK_PARTS:
        atomic_write(pack_dir / f"{part}.json", dump_json(nfc_deep(parts[part])))
    _copy_media(draft, media_src, pack_dir)
    # One file per added language that the teacher approved. They live under media/, which installed apps accept.
    for language in draft.get("translations") or {}:
        if language != draft["content"]["targetLanguage"] and language_publishable(draft, language):
            (pack_dir / "media").mkdir(parents=True, exist_ok=True)
            atomic_write(pack_dir / "media" / f"lang.{language}.json", dump_json(nfc_deep(pack_language(draft, language))))
    files = []
    for path in sorted(p for p in pack_dir.rglob("*") if p.is_file() and p.name != "manifest.json"):
        rel = path.relative_to(pack_dir).as_posix()
        files.append({"path": rel, "sha256": sha256_file(path), "bytes": path.stat().st_size,
                      "role": "server" if rel == "embeddings.json" else "client"})
    review = {k: draft["review"][k] for k in ("status", "approvedBy", "approvedAt") if k in draft["review"]}
    content = draft["content"]
    lic = {k: license_[k] for k in ("name", "attribution", "redistributable") if license_.get(k) is not None}
    manifest = {
        "schemaVersion": "1.0", "chapterId": draft["chapterId"], "version": version, "createdAt": now_iso(),
        "title": content["title"]["source"], "sourceLanguage": "en", "targetLanguage": content["targetLanguage"],
        "glossaryVersion": draft["glossary"]["glossaryVersion"], "contentHash": content_hash(files), "files": files,
        "license": lic, "generator": {"pipelineVersion": PIPELINE_VERSION, "models": models}, "review": review,
    }
    atomic_write(pack_dir / "manifest.json", dump_json(manifest))
    return manifest


def run_validator(pack_dir: Path) -> tuple[bool, list[str]]:
    """Run tools/validate_pack.py --strict as a subprocess (never imported). Returns (ok, ERROR/WARN lines)."""
    run = subprocess.run([sys.executable, str(validate_pack_script()), str(pack_dir), "--strict"],
                         capture_output=True, text=True, timeout=300)
    lines = [ln for ln in (run.stdout + run.stderr).splitlines() if ln.strip()]
    return run.returncode == 0, lines


def validation_failure(lines: list[str]) -> JobFailure:
    text = "\n".join(lines)
    code = "hash_mismatch" if any(k in text for k in ("hash mismatch", "size mismatch", "contentHash")) else "schema_mismatch"
    return JobFailure(code, f"tools/validate_pack.py --strict failed:\n{text[-1800:]}",
                      [{"path": "pack", "message": ln[:300]} for ln in lines if ln.startswith("ERROR")][:20])


def zip_pack(pack_dir: Path, out: Path) -> int:
    """Zip with exact relative paths, manifest first. Returns bytes a learner downloads (client files + manifest)."""
    files = sorted(p for p in pack_dir.rglob("*") if p.is_file())
    files.sort(key=lambda p: (p.name != "manifest.json" or p.parent != pack_dir, p.relative_to(pack_dir).as_posix()))
    tmp = out.with_name(f".tmp-{out.name}")
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(tmp, "w") as z:
        for path in files:
            rel = path.relative_to(pack_dir).as_posix()
            info = zipfile.ZipInfo(rel, date_time=ZIP_TIME)
            info.compress_type = zipfile.ZIP_STORED if rel.endswith((".opus", ".png", ".jpg")) else zipfile.ZIP_DEFLATED
            z.writestr(info, path.read_bytes())
    tmp.replace(out)
    manifest = json.loads((pack_dir / "manifest.json").read_text(encoding="utf-8"))
    return (pack_dir / "manifest.json").stat().st_size + sum(f["bytes"] for f in manifest["files"] if f["role"] == "client")
