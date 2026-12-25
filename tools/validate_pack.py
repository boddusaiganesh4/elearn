#!/usr/bin/env python3
"""Validate a chapter pack (directory or .zip) against the ALP contracts.

Usage: python tools/validate_pack.py PATH [--strict]

Exit code 0 = valid (warnings allowed), 1 = errors. The pipeline must run this on its own output before it
marks a build job succeeded. The registry must run the same checks on upload. Learner and studio developers
use it to check fixtures. Never fork or edit this file; request changes through a change request to the human integrator.
"""
import hashlib
import json
import re
import sys
import tempfile
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from alp_schemas import errors_for  # noqa: E402

JSON_FILES = {
    "content.json": "content.schema.json",
    "glossary.json": "glossary.schema.json",
    "study.json": "study.schema.json",
    "mindmap.json": "mindmap.schema.json",
    "qa.json": "qa.schema.json",
    "audio.json": "audio.schema.json",
    "embeddings.json": "embeddings.schema.json",
}
REQUIRED = ["content.json", "glossary.json", "study.json", "mindmap.json", "qa.json"]
TERM_RE = re.compile(r"\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\|([^\]]+)\]\]")


def content_hash(files):
    h = hashlib.sha256()
    for f in sorted(files, key=lambda x: x["path"]):
        h.update(f"{f['path']}\n{f['sha256']}\n".encode("utf-8"))
    return h.hexdigest()


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def check_english(content, glossary, study, mindmap, qa, err):
    """English is all or nothing: with content.english every item has its English, matched by id; without it there is none."""
    english = content.get("english")
    sentences = [(p, s) for p in content["paragraphs"] for s in p["sentences"]]
    blocks = [("glossary.json", glossary), ("study.json", study), ("mindmap.json", mindmap), ("qa.json", qa)]
    if english is None:
        for name, doc in blocks:
            if doc and "english" in doc:
                err(f"{name}: has english but content.english is missing")
        if any("sourceSimple" in s for _, s in sentences):
            err("content.json: sourceSimple without content.english")
        return
    for name, doc in blocks:
        if doc and "english" not in doc:
            err(f"{name}: english is missing")
    for p, s in sentences:
        if p["kind"] != "equation" and not s.get("sourceSimple"):
            err(f"sentence {s['id']}: no sourceSimple")

    def same(where, wanted, got, key="id"):
        a, b = [x[key] for x in wanted], [x[key] for x in got]
        if sorted(a, key=str) != sorted(b, key=str):
            err(f"english {where}: ids differ (missing {sorted(set(a) - set(b), key=str)}, unknown {sorted(set(b) - set(a), key=str)})")

    same("pages", content.get("pages", []), english.get("pages", []), "n")
    same("figures", content.get("figures", []), english.get("figures", []))
    same("equations", content.get("equations", []), english.get("equations", []))
    if glossary and "english" in glossary:
        same("glossary", [t for t in glossary["terms"] if t["definition"]], glossary["english"]["terms"])
    if study and "english" in study:
        for key in ("flashcards", "quiz", "workedExamples", "comparisonTables"):
            same(key, study.get(key, []), study["english"].get(key, []))
        options = {q["id"]: [o["id"] for o in q["options"]] for q in study["quiz"]}
        for q in study["english"]["quiz"]:
            if q["id"] in options and [o["id"] for o in q["options"]] != options[q["id"]]:
                err(f"english quiz {q['id']}: option ids differ")
    if mindmap and "english" in mindmap:
        same("mindmap", mindmap["nodes"], mindmap["english"]["nodes"])
    if qa and "english" in qa:
        same("qa", qa["items"], qa["english"]["items"])


LESSON = "media/lesson.json"


def check_lesson(lesson, listed, pids, err, warn):
    """The audio lesson: ids unique and in their own topic, cited paragraphs real, one listed file per line, no clip left over."""
    seen, files = set(), set()
    topics = [t["id"] for t in lesson["topics"]]
    if len(set(topics)) != len(topics):
        err("lesson: duplicate topic ids")
    for t in lesson["topics"]:
        for part, letter in (("lines", "l"), ("again", "a")):
            for ln in t[part]:
                if not ln["id"].startswith(f"{t['id']}.{letter}"):
                    err(f"lesson {ln['id']}: does not belong to {t['id']} {part}")
                if ln["id"] in seen:
                    err(f"lesson: duplicate line id {ln['id']}")
                seen.add(ln["id"])
                if ln["file"] != f"audio/lesson.{ln['id']}.opus":
                    err(f"lesson {ln['id']}: file name does not match the line")
                if ln["file"] not in listed:
                    err(f"lesson: file not in manifest {ln['file']}")
                files.add(ln["file"])
                for i in ln["paragraphIds"]:
                    if i not in pids:
                        err(f"lesson {ln['id']}: cites unknown paragraph {i}")
        if t["kind"] == "topic" and not t["again"]:
            warn(f"lesson {t['id']}: no 'explain again' part")
    for path in listed:
        if path.startswith("audio/lesson.") and path not in files:
            err(f"lesson: clip without a line {path}")


def validate(root: Path, strict: bool = False):
    errors, warnings = [], []
    err, warn = errors.append, warnings.append

    mpath = root / "manifest.json"
    if not mpath.exists():
        return ["manifest.json missing"], warnings
    manifest = json.loads(mpath.read_text(encoding="utf-8"))
    for m in errors_for("manifest.schema.json", manifest):
        err(f"manifest.json {m}")
    files = manifest.get("files", [])
    listed = {f["path"]: f for f in files if isinstance(f, dict) and "path" in f}

    # file presence, hashes, roles, path safety
    for path, f in listed.items():
        if ".." in path or path.startswith("/"):
            err(f"unsafe path in manifest: {path}")
            continue
        fp = root / path
        if not fp.exists():
            err(f"listed file missing: {path}")
            continue
        if fp.stat().st_size != f.get("bytes"):
            err(f"size mismatch: {path}")
        if sha256_file(fp) != f.get("sha256"):
            err(f"hash mismatch: {path}")
        expected_role = "server" if path == "embeddings.json" else "client"
        if f.get("role") != expected_role:
            err(f"wrong role for {path}: expected {expected_role}")
    on_disk = {str(p.relative_to(root)).replace("\\", "/") for p in root.rglob("*") if p.is_file()}
    for extra in sorted(on_disk - set(listed) - {"manifest.json"}):
        err(f"file not listed in manifest: {extra}")
    if "contentHash" in manifest and files:
        if content_hash(files) != manifest["contentHash"]:
            err("contentHash does not match recomputed value")
    for req in REQUIRED:
        if req not in listed:
            err(f"required file not in manifest: {req}")

    # schema validation of each JSON file
    docs = {}
    for name, schema in JSON_FILES.items():
        fp = root / name
        if not fp.exists():
            continue
        try:
            docs[name] = json.loads(fp.read_text(encoding="utf-8"))
        except Exception as e:  # noqa: BLE001
            err(f"{name}: not valid JSON ({e})")
            continue
        for m in errors_for(schema, docs[name]):
            err(f"{name} {m}")
    content = docs.get("content.json")
    if not content:
        return errors, warnings

    # identity consistency
    for name, d in docs.items():
        if d.get("chapterId") != manifest.get("chapterId"):
            err(f"{name}: chapterId differs from manifest")
    if content.get("targetLanguage") != manifest.get("targetLanguage"):
        err("targetLanguage differs between content.json and manifest.json")
    if "audio.json" in docs and docs["audio.json"].get("language") != manifest.get("targetLanguage"):
        err("audio.json language differs from manifest targetLanguage")
    gl = docs.get("glossary.json")
    if gl and gl.get("glossaryVersion") != manifest.get("glossaryVersion"):
        err("glossaryVersion differs between glossary.json and manifest.json")

    # ids
    pids, sids, eq_ids, fig_ids = set(), set(), set(), set()
    for e in content.get("equations", []):
        eq_ids.add(e["id"])
    for f in content.get("figures", []):
        fig_ids.add(f["id"])
        if f["file"] not in listed:
            err(f"figure file not in manifest: {f['file']}")
    for p in content["paragraphs"]:
        if p["id"] in pids:
            err(f"duplicate paragraph id {p['id']}")
        pids.add(p["id"])
        if p["kind"] == "heading" and "headingLevel" not in p:
            err(f"{p['id']}: heading without headingLevel")
        if p["kind"] == "equation" and p.get("equationId") not in eq_ids:
            err(f"{p['id']}: equationId missing or unknown")
        if p["kind"] == "figure" and p.get("figureId") not in fig_ids:
            err(f"{p['id']}: figureId missing or unknown")
        for s in p["sentences"]:
            if not s["id"].startswith(p["id"] + "."):
                err(f"sentence {s['id']} does not belong to paragraph {p['id']}")
            if s["id"] in sids:
                err(f"duplicate sentence id {s['id']}")
            sids.add(s["id"])

    # pages (optional): unique numbers in order, pictures listed, every paragraph on a page that exists
    pages = content.get("pages", [])
    numbers = [pg["n"] for pg in pages]
    if numbers != sorted(set(numbers)):
        err("pages: n must be unique and in order")
    for pg in pages:
        if pg.get("image") and pg["image"] not in listed:
            err(f"page picture not in manifest: {pg['image']}")
    known = set(numbers)
    for p in content["paragraphs"]:
        if "page" in p and p["page"] not in known:
            err(f"{p['id']}: page {p['page']} is not listed in pages")

    term_ids = {t["id"] for t in gl["terms"]} if gl else set()

    def check_text(where, text):
        for tid, _ in TERM_RE.findall(text or ""):
            if tid not in term_ids:
                err(f"{where}: unknown term marker [[{tid}|...]]")

    for p in content["paragraphs"]:
        for s in p["sentences"]:
            check_text(s["id"] + ".standard", s["standard"])
            check_text(s["id"] + ".simple", s["simple"])

    def check_cites(where, ids):
        for i in ids or []:
            if i not in pids:
                err(f"{where}: cites unknown paragraph {i}")

    if gl:
        for t in gl["terms"]:
            check_cites(f"glossary {t['id']}", t["paragraphIds"])
    study = docs.get("study.json")
    if study:
        check_cites("study.summary", study["summary"]["paragraphIds"])
        check_text("study.summary", study["summary"]["text"])
        for c in study["flashcards"]:
            check_cites(f"flashcard {c['id']}", c["paragraphIds"])
            if c.get("termId") and c["termId"] not in term_ids:
                err(f"flashcard {c['id']}: unknown termId")
        for w in study.get("workedExamples", []):
            check_cites(f"workedExample {w['id']}", w["paragraphIds"])
        for t in study.get("comparisonTables", []):
            check_cites(f"comparison table {t['id']}", t["paragraphIds"])
            if any(len(r) != len(t["columns"]) for r in t["rows"]):
                err(f"comparison table {t['id']}: a row does not have one cell per column")
        for q in study["quiz"]:
            check_cites(f"quiz {q['id']}", q["paragraphIds"])
            oids = [o["id"] for o in q["options"]]
            if len(set(oids)) != len(oids):
                err(f"quiz {q['id']}: duplicate option ids")
            if q["correctOptionId"] not in oids:
                err(f"quiz {q['id']}: correctOptionId not among options")
            for o in q["options"]:
                if o["id"] != q["correctOptionId"] and not o.get("ifChosen"):
                    warn(f"quiz {q['id']} option {o['id']}: no ifChosen feedback")
    qa = docs.get("qa.json")
    if qa:
        for it in qa["items"]:
            check_cites(f"qa {it['id']}", it["paragraphIds"])
            check_text(f"qa {it['id']}", it["answer"])
    mm = docs.get("mindmap.json")
    if mm:
        nodes = {n["id"]: n for n in mm["nodes"]}
        if len(nodes) != len(mm["nodes"]):
            err("mindmap: duplicate node ids")
        roots = [n for n in mm["nodes"] if n["depth"] == 0]
        if len(roots) != 1 or roots[0]["parentId"] is not None:
            err("mindmap: need exactly one depth-0 root with parentId null")
        chunks = [n for n in mm["nodes"] if n["depth"] == 1]
        lo, hi = (4, 5) if strict else (2, 5)
        if not lo <= len(chunks) <= hi:
            (err if strict else warn)(f"mindmap: {len(chunks)} chunks (expected {lo}-{hi})")
        for n in mm["nodes"]:
            check_cites(f"mindmap {n['id']}", n["paragraphIds"])
            if n["depth"] > 0:
                par = nodes.get(n["parentId"])
                if not par or par["depth"] != n["depth"] - 1:
                    err(f"mindmap {n['id']}: parent missing or wrong depth")
            if n["depth"] == 2 and not (n.get("definition") and n.get("example")):
                err(f"mindmap {n['id']}: depth-2 node needs definition and example")
            if n.get("termId") and n["termId"] not in term_ids:
                err(f"mindmap {n['id']}: unknown termId")
    check_english(content, gl, study, mm, qa, err)
    au = docs.get("audio.json")
    if au:
        seen = set()
        for t in au["tracks"]:
            if t["sentenceId"] not in sids:
                err(f"audio: unknown sentence {t['sentenceId']}")
            if t["file"] not in listed:
                err(f"audio: file not in manifest {t['file']}")
            seen.add((t["sentenceId"], t["level"]))
        for sid in sids:
            if (sid, "simple") not in seen:
                warn(f"audio: no simple-level track for {sid}")
    if LESSON in listed and (root / LESSON).is_file():
        try:
            lesson = json.loads((root / LESSON).read_text(encoding="utf-8"))
        except ValueError as e:
            err(f"{LESSON}: not valid JSON ({e})")
        else:
            problems = errors_for("lesson.schema.json", lesson)
            for m in problems:
                err(f"{LESSON} {m}")
            if not problems:
                if lesson["chapterId"] != manifest.get("chapterId"):
                    err(f"{LESSON}: chapterId differs from manifest")
                check_lesson(lesson, listed, pids, err, warn)
    elif any(p.startswith("audio/lesson.") for p in listed):
        err("lesson clips without media/lesson.json")
    em = docs.get("embeddings.json")
    if em:
        for v in em["vectors"]:
            if v["paragraphId"] not in pids:
                err(f"embeddings: unknown paragraph {v['paragraphId']}")
            if len(v["vector"]) != em["dimensions"]:
                err(f"embeddings: wrong length for {v['paragraphId']}")
        if strict and em["dimensions"] != 768:
            err("embeddings: dimensions must be 768 in strict mode")
    return errors, warnings


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    strict = "--strict" in sys.argv
    if not args:
        print(__doc__)
        return 2
    target = Path(args[0])
    tmp = None
    if target.is_file() and target.suffix == ".zip":
        tmp = tempfile.TemporaryDirectory()
        with zipfile.ZipFile(target) as z:
            for n in z.namelist():
                if ".." in n or n.startswith("/"):
                    print(f"ERROR unsafe zip entry {n}")
                    return 1
            z.extractall(tmp.name)
        target = Path(tmp.name)
    errors, warnings = validate(target, strict)
    for w in warnings:
        print("WARN ", w)
    for e in errors:
        print("ERROR", e)
    print(f"{len(errors)} error(s), {len(warnings)} warning(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
