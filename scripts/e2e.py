#!/usr/bin/env python3
"""End-to-end scenario (Ref 12 section 5) against the real services, LLM_PROVIDER=fake.

Start the services first:  node scripts/dev.mjs start
Run:                       .venv/Scripts/python scripts/e2e.py        (Windows)   |   .venv/bin/python scripts/e2e.py

Steps 1-7 and 9-12 are driven over HTTP exactly as the browsers would. Step 8 (the learner app itself, offline) is covered by the
Playwright suite in services/learner; here a scripted "learner" does the same HTTP calls (index, manifest, hash-checked files, tutor,
events, replies). Every line printed is a real result; the script exits 1 on the first failure.
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
PIPELINE, STUDIO, REGISTRY, TUTOR = (f"http://localhost:{p}" for p in (8101, 8102, 8103, 8104))
# Sign in as the studio admin (the local default unless ADMIN_EMAIL / ADMIN_PASSWORD are set); filled in by sign_in().
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@elearn.local")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "elearn-admin")
TEACHER: dict[str, str] = {}
CHAPTER = "how-plants-make-food"  # the same id in every run: registry layout v2 stores packs per class (plan 6.12)
LEARNER = "a1b2c3d4e5f60718"
http = httpx.Client(timeout=60)
for _stream in (sys.stdout, sys.stderr):  # Hindi answers in the output; Windows pipes default to cp1252
    _stream.reconfigure(encoding="utf-8")
results: list[tuple[str, bool, str]] = []


def step(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, ok, detail))
    print(f"{'ok  ' if ok else 'FAIL'} {name}{(' - ' + detail) if detail else ''}", flush=True)
    if not ok:
        print("\nstopped at the first failure; see the line above", file=sys.stderr)
        sys.exit(1)


def poll(fn, want, what: str, timeout=120, every=1.0):
    end = time.time() + timeout
    last = None
    while time.time() < end:
        last = fn()
        if want(last):
            return last
        time.sleep(every)
    step(what, False, f"timed out, last={last!r}")


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def chapter_status(code: str) -> dict:
    return http.get(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}", headers=TEACHER).json()


def install(code: str, into: Path) -> dict:
    """What the learner app does: class index, manifest, every client file hash-checked."""
    index = http.get(f"{REGISTRY}/v1/classes/{code}").json()
    ch = index["chapters"][0]
    manifest = http.get(REGISTRY + ch["manifestUrl"]).json()
    base = ch["manifestUrl"].rsplit("/", 1)[0]
    into.mkdir(parents=True, exist_ok=True)
    (into / "manifest.json").write_bytes(http.get(REGISTRY + ch["manifestUrl"]).content)
    for f in manifest["files"]:
        if f["role"] != "client":
            continue
        data = http.get(f"{REGISTRY}{base}/{f['path']}").content
        assert sha(data) == f["sha256"], f"hash mismatch for {f['path']}"
        (into / f["path"]).parent.mkdir(parents=True, exist_ok=True)
        (into / f["path"]).write_bytes(data)
    return {"index": index, "manifest": manifest, "version": ch["version"]}


def edit_one_sentence(code: str, suffix: str) -> int:
    lock = http.post(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/lock", headers=TEACHER, json={"holder": "e2e-tab"})
    assert lock.status_code == 200, lock.text
    r = http.get(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/draft", headers=TEACHER)
    draft, etag = r.json(), r.headers["etag"]
    sent = draft["content"]["paragraphs"][1]["sentences"][0]
    sent["standard"] = sent["standard"].rstrip() + suffix
    put = http.put(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/draft", headers={**TEACHER, "If-Match": etag, "X-Lock-Holder": "e2e-tab"}, json=draft)
    assert put.status_code == 200, put.text
    return put.json()["revision"]


def english_review(code: str) -> None:
    """Plan phase 9: the teacher checks the English before approving. Changed class-language text is marked, written again,
    then ticked as read; only then does the pack carry it."""
    chapter = f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}"

    def read() -> tuple[dict, dict]:
        r = http.get(f"{chapter}/draft", headers=TEACHER)
        return r.json(), {**TEACHER, "If-Match": r.headers["etag"], "X-Lock-Holder": "e2e-tab"}

    draft, headers = read()
    english = draft.get("english") or {}
    step("4 the draft comes with English to check", bool(english.get("sentences")) and bool(english.get("summary")) and not english.get("checked"), ", ".join(sorted(english)))
    draft["study"]["summary"]["text"] += " (\u0928\u092f\u093e)"
    r = http.put(f"{chapter}/draft", headers=headers, json=draft)
    step("4 changing the class text marks its English out of date", r.status_code == 200 and "summary" in r.json()["english"].get("stale", []), r.text[:160] if r.status_code != 200 else str(r.json()["english"].get("stale")))
    _, headers = read()
    r = http.post(f"{chapter}/draft/english", headers=headers)
    step("4 write the missing English", r.status_code == 200 and not r.json()["english"].get("stale"), r.text[:160] if r.status_code != 200 else "no longer out of date")
    draft, headers = read()
    draft["english"]["checked"] = True
    r = http.put(f"{chapter}/draft", headers=headers, json=draft)
    step("4 the teacher ticks the English as checked", r.status_code == 200 and r.json()["english"].get("checked") is True, r.text[:160] if r.status_code != 200 else f"revision {r.json()['revision']}")


def sign_in() -> str:
    r = http.post(f"{STUDIO}/v1/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    if r.status_code != 200:
        return f"{r.status_code} {r.text[:160]}"
    TEACHER["Authorization"] = f"Bearer {r.json()['token']}"
    return "" if not r.json()["user"]["mustChangePassword"] else "the admin must choose a new password first; sign in once in the studio"


def approve_and_build(code: str) -> None:
    a = http.post(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/approve", headers=TEACHER, json={})
    assert a.status_code == 200, a.text
    b = http.post(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/build", headers=TEACHER)
    assert b.status_code == 202, b.text
    poll(lambda: chapter_status(code)["status"], lambda s: s in ("built", "failed"), "build finished", timeout=180)
    assert chapter_status(code)["status"] == "built", chapter_status(code)


def classes_and_textbooks(pdf: Path) -> None:
    """A textbook chapter published to two classes, found by a student of the second, and counted for the teacher."""
    # 13 -------------------------------------------------------------- two sections, one with a textbook
    base = {"subject": "Science", "grade": 7, "language": "hi", "teacherName": "Mrs. Lakshmi"}
    r = http.post(f"{STUDIO}/v1/classes", headers=TEACHER, json={**base, "name": "Class 7 A Science", "section": "A",
                  "textbook": {"title": "Curiosity", "chapters": ["1. How plants make food", "2. Heat"]}})
    step("13 create a class with a section and a textbook", r.status_code == 201, r.text[:160])
    a = r.json()["classCode"]
    r = http.post(f"{STUDIO}/v1/classes", headers=TEACHER, json={**base, "name": "Class 7 B Science", "section": "B"})
    step("13 create a second class", r.status_code == 201, r.text[:120])
    b = r.json()["classCode"]
    index = http.get(f"{REGISTRY}/v1/classes/{a}").json()
    book = index["textbooks"][0]
    step("13 class index has the section and the chapter list, numbering removed",
         index["section"] == "A" and [c["title"] for c in book["chapters"]] == ["How plants make food", "Heat"], json.dumps(book)[:120])

    # 14 -------------------------------------------------------------- a textbook chapter, published to both
    r = http.post(f"{STUDIO}/v1/classes/{a}/chapters", headers=TEACHER, json={"chapterId": CHAPTER, "title": "How plants make food",
                  "textbook": {"id": book["id"], "number": 1}, "license": {"name": "Original sample text", "redistributable": True}})
    step("14 add chapter 1 of the textbook", r.status_code == 201, r.text[:160])
    r = http.post(f"{STUDIO}/v1/classes/{a}/chapters/{CHAPTER}/sources", headers=TEACHER, files={"file": ("sample-chapter.pdf", pdf.read_bytes(), "application/pdf")})
    step("14 upload source", r.status_code == 201, r.text[:120])
    http.post(f"{STUDIO}/v1/classes/{a}/chapters/{CHAPTER}/draft/generate", headers=TEACHER)
    st = poll(lambda: chapter_status(a), lambda c: c["status"] in ("draft_ready", "failed"), "14 draft ready")
    step("14 draft ready", st["status"] == "draft_ready")
    edit_one_sentence(a, " (checked)")
    approve_and_build(a)
    targets = http.get(f"{STUDIO}/v1/classes/{a}/chapters/{CHAPTER}/publish", headers=TEACHER).json()
    step("14 the second class is offered for publishing", any(t["classCode"] == b and not t.get("blocked") for t in targets["targets"]), json.dumps(targets)[:120])
    r = http.post(f"{STUDIO}/v1/classes/{a}/chapters/{CHAPTER}/publish", headers=TEACHER, json={"alsoTo": [b], "announce": True})
    step("14 publish to two classes", r.status_code == 201 and [x["classCode"] for x in r.json()["also"]] == [b] and not r.json()["failed"], r.text[:200])
    for code in (a, b):
        i = http.get(f"{REGISTRY}/v1/classes/{code}").json()
        ch = i["chapters"][0]
        got = http.get(REGISTRY + ch["manifestUrl"])
        step(f"14 class {i['section']} lists it at its textbook place, announced, with its own pack",
             (ch["textbookId"], ch["number"], ch.get("announce")) == (book["id"], 1, True) and i["textbooks"][0]["title"] == "Curiosity"
             and ch["manifestUrl"].startswith(f"/class-packs/{code}/") and got.status_code == 200 and got.json()["version"] == ch["version"], ch["manifestUrl"])
    r = http.post(f"{STUDIO}/v1/classes/{a}/chapters/{CHAPTER}/publish", headers=TEACHER, json={"alsoTo": [b], "announce": True})
    step("14 sending the same pack again keeps the versions", r.status_code == 201 and r.json()["version"] == 1 and r.json()["also"][0]["version"] == 1, r.text[:160])
    r = http.post(f"{STUDIO}/v1/classes/{b}/chapters/{CHAPTER}/draft/generate", headers=TEACHER)
    step("14 the copy is changed only at the original", r.status_code == 409, r.text[:120])

    # 15 -------------------------------------------------------------- a student of the second class
    email = f"e2e-{int(time.time())}@school.example"
    r = http.post(f"{STUDIO}/v1/classes/{b}/members", headers=TEACHER, json={"email": email, "name": "Asha", "role": "student"})
    step("15 teacher adds a student to class B", r.status_code == 201, r.text[:100])
    temp = r.json()["temporaryPassword"]
    token = http.post(f"{STUDIO}/v1/auth/login", json={"email": email, "password": temp}).json()["token"]
    student = {"Authorization": f"Bearer {token}"}
    r = http.put(f"{STUDIO}/v1/me/password", headers=student, json={"current": temp, "password": "green leaves cook sunlight"})
    step("15 student chooses a password", r.status_code in (200, 204), r.text[:100])
    if r.content and "token" in r.json():
        student = {"Authorization": f"Bearer {r.json()['token']}"}
    before = chapter_status(b)["delivery"]
    r = http.post(f"{STUDIO}/v1/me/downloads", headers=student, json={"classCode": b, "chapterId": CHAPTER, "version": 1})
    step("15 student's app reports the download", r.status_code == 204, r.text[:120])
    after = chapter_status(b)["delivery"]
    step("15 the teacher's count goes up", before == {"have": 0, "students": 1} and after == {"have": 1, "students": 1}, f"{before} -> {after}")
    r = http.post(f"{STUDIO}/v1/me/downloads", headers=student, json={"classCode": a, "chapterId": CHAPTER, "version": 1})
    step("15 a class the student is not in is refused", r.status_code == 404, r.text[:100])


def pages_and_restricted(pdf: Path) -> None:
    """A chapter made page by page from a book that may not be shared: change a page, publish, download as a member only."""
    # 16 -------------------------------------------------------------- pages in the draft
    r = http.post(f"{STUDIO}/v1/classes", headers=TEACHER, json={"name": "Class 7 C Science", "subject": "Science", "grade": 7, "language": "hi", "teacherName": "Mrs. Lakshmi"})
    step("16 create class", r.status_code == 201, r.text[:120])
    code = r.json()["classCode"]
    chapter = f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}"
    r = http.post(f"{STUDIO}/v1/classes/{code}/chapters", headers=TEACHER, json={"chapterId": CHAPTER, "title": "How plants make food",
                  "license": {"name": "All rights reserved", "redistributable": False}})
    step("16 add a chapter that may not be shared", r.status_code == 201, r.text[:160])
    http.post(f"{chapter}/sources", headers=TEACHER, files={"file": ("sample-chapter.pdf", pdf.read_bytes(), "application/pdf")})
    http.post(f"{chapter}/draft/generate", headers=TEACHER)
    st = poll(lambda: chapter_status(code), lambda c: c["status"] in ("draft_ready", "failed"), "16 draft ready")
    step("16 draft ready", st["status"] == "draft_ready")
    lock = http.post(f"{chapter}/lock", headers=TEACHER, json={"holder": "e2e-tab"})
    r = http.get(f"{chapter}/draft", headers=TEACHER)
    draft = r.json()
    pages = draft["content"].get("pages", [])
    step("16 every page is explain, short or skip and has a picture", bool(pages) and all(p["mode"] in ("explain", "short", "skip") and p.get("image") for p in pages),
         str([(p["label"], p["mode"]) for p in pages]))
    pic = http.get(f"{chapter}/page-pictures/{draft['draftId']}/1", headers=TEACHER)
    step("16 the teacher sees the page picture", lock.status_code == 200 and pic.status_code == 200 and pic.content[:3] == b"\xff\xd8\xff", f"{pic.status_code} {len(pic.content)} bytes")

    # 17 -------------------------------------------------------------- the teacher changes a page
    n = next(p["n"] for p in pages if p["mode"] == "explain")
    edit_headers = {**TEACHER, "If-Match": r.headers["etag"], "X-Lock-Holder": "e2e-tab"}
    r = http.post(f"{chapter}/draft/pages/{n}", headers=edit_headers, json={"mode": "short"})
    step("17 make a page again as short", r.status_code == 200 and next(p for p in r.json()["content"]["pages"] if p["n"] == n)["mode"] == "short", r.text[:200])
    changed, etag = r.json(), r.headers["etag"]
    step("17 an old revision is refused", http.post(f"{chapter}/draft/pages/{n}", headers=edit_headers, json={"mode": "explain"}).status_code == 409)
    for f in changed["flags"]:
        f["resolved"] = True
    r = http.put(f"{chapter}/draft", headers={**TEACHER, "If-Match": etag, "X-Lock-Holder": "e2e-tab"}, json=changed)
    step("17 the teacher checks the flags and saves", r.status_code == 200, r.text[:200])
    approve_and_build(code)
    r = http.post(f"{chapter}/publish", headers=TEACHER, json={})
    step("17 approve, build and publish", r.status_code == 201, r.text[:120])

    # 18 -------------------------------------------------------------- only class members download it
    ch = http.get(f"{REGISTRY}/v1/classes/{code}").json()["chapters"][0]
    manifest = http.get(REGISTRY + ch["manifestUrl"]).json()
    base = ch["manifestUrl"].rsplit("/", 1)[0]
    picture = f"{REGISTRY}{base}/media/page-001.jpg"
    listed = any(f["path"] == "media/page-001.jpg" for f in manifest["files"])
    step("18 the pack has the page pictures and the manifest stays readable", listed and manifest["license"]["redistributable"] is False)
    step("18 a stranger cannot fetch a page or the text", http.get(picture).status_code == 401 and http.get(f"{REGISTRY}{base}/content.json").status_code == 401)
    email = f"e2e-pages-{int(time.time())}@school.example"
    temp = http.post(f"{STUDIO}/v1/classes/{code}/members", headers=TEACHER, json={"email": email, "name": "Ravi", "role": "student"}).json()["temporaryPassword"]
    signed = http.post(f"{STUDIO}/v1/auth/login", json={"email": email, "password": temp}).json()["token"]
    student = {"Authorization": f"Bearer {signed}"}
    r = http.put(f"{STUDIO}/v1/me/password", headers=student, json={"current": temp, "password": "green leaves cook sunlight"})
    if r.content and "token" in r.json():
        student = {"Authorization": f"Bearer {r.json()['token']}"}
    r = http.post(f"{STUDIO}/v1/me/download-token", headers=student, json={"classCode": code})
    step("18 a student of the class gets a download token", r.status_code == 200, r.text[:120])
    got = http.get(picture, headers={"Authorization": f"Bearer {r.json()['token']}"})
    step("18 with it the page downloads, privately cached", got.status_code == 200 and "private" in got.headers.get("cache-control", ""), f"{got.status_code} {got.headers.get('cache-control')}")
    other = http.get(f"{STUDIO}/v1/classes", headers=TEACHER).json()
    outside = next((c["classCode"] for c in other if c["classCode"] != code), None)
    r = http.post(f"{STUDIO}/v1/me/download-token", headers=student, json={"classCode": outside})
    step("18 no token for a class the student is not in", r.status_code == 404, r.text[:100])


def main() -> None:
    # 1 ---------------------------------------------------------------- health
    for name, url in (("pipeline", PIPELINE), ("studio-api", STUDIO), ("registry", REGISTRY), ("tutor-gateway", TUTOR)):
        r = http.get(f"{url}/v1/health")
        step(f"1 health {name}", r.status_code == 200 and r.json().get("status") == "ok")
    problem = sign_in()
    step("1 studio admin signs in with email and password", not problem, problem or ADMIN_EMAIL)

    # 2 ---------------------------------------------------------------- create class
    r = http.post(f"{STUDIO}/v1/classes", headers=TEACHER, json={"name": "Class 7 Science", "subject": "Science", "grade": 7, "language": "hi", "teacherName": "Mrs. Lakshmi"})
    step("2 create class", r.status_code == 201, r.text[:120])
    code = r.json()["classCode"]
    global CHAPTER
    # The same chapterId in every run (so in many classes): registry layout v2 stores packs per class (plan 6.12).
    CHAPTER = "how-plants-make-food"
    reg = http.get(f"{REGISTRY}/v1/classes/{code}")
    step("2 registry knows the class, no chapters", reg.status_code == 200 and reg.json()["chapters"] == [], code)

    # 3 ---------------------------------------------------------------- source and draft
    pdf = ROOT / "contracts" / "fixtures" / "sample-chapter.pdf"
    if not pdf.exists():
        subprocess.run([sys.executable, str(ROOT / "tools" / "make_sample_pdf.py")], check=True)
    r = http.post(f"{STUDIO}/v1/classes/{code}/chapters", headers=TEACHER, json={"chapterId": CHAPTER, "title": "How plants make food", "license": {"name": "Original sample text", "redistributable": True}})
    step("3 create chapter", r.status_code == 201, r.text[:120])
    r = http.post(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/sources", headers=TEACHER, files={"file": ("sample-chapter.pdf", pdf.read_bytes(), "application/pdf")})
    step("3 upload source", r.status_code == 201, r.text[:120])
    r = http.post(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/draft/generate", headers=TEACHER)
    step("3 generate draft accepted", r.status_code == 202, r.text[:120])
    st = poll(lambda: chapter_status(code), lambda c: c["status"] in ("draft_ready", "failed"), "3 draft ready")
    step("3 draft ready", st["status"] == "draft_ready", f"revision {st['draftRevision']}")

    # 4 ---------------------------------------------------------------- lock, edit, save
    rev = edit_one_sentence(code, " (checked)")
    step("4 lock, edit with If-Match, revision increments", rev == 2, f"revision {rev}")
    english_review(code)

    # 5 ---------------------------------------------------------------- approve, build
    approve_and_build(code)
    step("5 approve and build", True)

    # 6 ---------------------------------------------------------------- publish
    r = http.post(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/publish", headers=TEACHER, json={"changelog": "First version"})
    step("6 publish", r.status_code == 201, r.text[:120])
    index = http.get(f"{REGISTRY}/v1/classes/{code}").json()
    ch = index["chapters"][0]
    step("6 class index lists the chapter at version 1", ch["chapterId"] == CHAPTER and ch["version"] == 1)
    step("6 pack is stored under the class (layout v2)", ch["manifestUrl"] == f"/class-packs/{code}/{CHAPTER}/1/manifest.json", ch["manifestUrl"])
    manifest1 = http.get(REGISTRY + ch["manifestUrl"]).json()
    server_files = [f["path"] for f in manifest1["files"] if f["role"] == "server"]
    base = ch["manifestUrl"].rsplit("/", 1)[0]
    step("6 server-role file is 404 on the public route", bool(server_files) and all(http.get(f"{REGISTRY}{base}/{p}").status_code == 404 for p in server_files), ", ".join(server_files))
    etag = http.get(f"{REGISTRY}/v1/classes/{code}").headers.get("etag")
    step("6 class index ETag gives 304", http.get(f"{REGISTRY}/v1/classes/{code}", headers={"If-None-Match": etag}).status_code == 304)

    # 7 ---------------------------------------------------------------- validator on the downloaded pack
    tmp = Path(tempfile.mkdtemp(prefix="alp-e2e-"))
    v1 = install(code, tmp / "v1")
    # the validator wants every manifest file, so also fetch the server file with the internal token
    for p in server_files:
        data = http.get(f"{REGISTRY}/internal{base}/{p}", headers={"X-Service-Token": os.environ.get("SERVICE_TOKEN", "dev-service-token")}).content
        (tmp / "v1" / p).write_bytes(data)
    out = subprocess.run([sys.executable, str(ROOT / "tools" / "validate_pack.py"), str(tmp / "v1"), "--strict"], capture_output=True, text=True)
    step("7 validate_pack --strict on the downloaded pack", out.returncode == 0, out.stdout.strip().splitlines()[-1])
    parts = {name: json.loads((tmp / "v1" / f"{name}.json").read_text(encoding="utf-8")) for name in ("content", "study", "glossary", "mindmap", "qa")}
    without = [name for name, part in parts.items() if "english" not in part]
    simple = [s.get("sourceSimple") for p in parts["content"]["paragraphs"] if p["kind"] != "equation" for s in p["sentences"]]
    step("7 the pack carries the checked English inside the same files", not without and bool(simple) and all(simple), f"missing in {without}" if without else f"{len(simple)} simple sentences")

    # 8 ---------------------------------------------------------------- scripted learner: install and tutor
    step("8 learner installed every client file with matching hashes", v1["version"] == 1)
    qa = json.loads((tmp / "v1" / "qa.json").read_text(encoding="utf-8"))
    ask = {"classCode": code, "chapterId": CHAPTER, "chapterVersion": 1, "question": "क्लोरोफिल क्या है?", "mode": "new_to_this", "readingLevel": "simple", "history": []}
    r = http.post(f"{TUTOR}/v1/tutor/ask", json=ask)
    step("8 tutor answers an in-chapter question with citations", r.status_code == 200 and r.json()["grounded"] and r.json()["paragraphIds"], r.text[:100])
    r = http.post(f"{TUTOR}/v1/tutor/ask", json={**ask, "question": "Who won the cricket world cup in 2011?"})
    step("8 out-of-chapter question: grounded=false, canEscalate", r.status_code == 200 and not r.json()["grounded"] and r.json()["canEscalate"])
    step("8 offline Q&A exists in the pack", len(qa["items"]) >= 2, f"{len(qa['items'])} items")
    r = http.post(f"{TUTOR}/v1/tutor/ask", json={**ask, "question": "What is chlorophyll?", "answerLanguage": "en"})
    answer = r.json().get("answer", "") if r.status_code == 200 else ""
    step("8 tutor answers in English when asked to", r.status_code == 200 and r.json()["grounded"] and bool(answer) and not any("\u0900" <= c <= "\u097f" for c in answer), r.text[:120])

    # 9 ---------------------------------------------------------------- events
    events = json.loads((ROOT / "contracts" / "fixtures" / "events.example.json").read_text(encoding="utf-8"))["events"]
    alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
    stamp = int(time.time() * 1000)
    for i, e in enumerate(events):  # fresh ULIDs each run: event ids are unique across the whole studio database
        e["eventId"] = "".join(alphabet[(stamp >> (5 * k)) % 32] for k in range(9, -1, -1)) + "".join(alphabet[(os.getpid() * 7 + i * 13 + k * 5) % 32] for k in range(16))
        e["classCode"], e["learnerId"] = code, LEARNER
        # dated now: insights counts only the last two weeks, and the fixture's dates get old
        e["occurredAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    r1 = http.post(f"{STUDIO}/v1/events", json={"events": events})
    r2 = http.post(f"{STUDIO}/v1/events", json={"events": events})
    step("9 events: 3 accepted then 3 duplicates", r1.json()["accepted"] == 3 and r2.json()["duplicates"] == 3, f"{r1.json()} / {r2.json()}")
    ins = http.get(f"{STUDIO}/v1/classes/{code}/insights", headers=TEACHER).json()
    # One learner is below the privacy floor (INSIGHTS_MIN_GROUP, default 5): the quiz is held back and counted, the question is listed.
    step("9 insights: privacy floor holds back one learner's quiz, question listed, no learner id",
         ins["activeLearners"] == 1 and not ins["quizzes"] and ins.get("hiddenBelowFloor", 0) >= 1
         and len(ins["escalatedQuestions"]) == 1 and LEARNER not in json.dumps(ins),
         f"activeLearners={ins['activeLearners']} quizzes={len(ins['quizzes'])} hidden={ins.get('hiddenBelowFloor')}")

    # 10 --------------------------------------------------------------- reply
    qid = events[2]["eventId"]
    r = http.post(f"{STUDIO}/v1/classes/{code}/questions/{qid}/reply", headers=TEACHER, json={"text": "Plants make food in the day; at night they use it."})
    step("10 teacher replies", r.status_code == 204, r.text[:80])
    rep = http.get(f"{STUDIO}/v1/public/classes/{code}/replies", params={"learnerId": LEARNER, "since": "2026-01-01T00:00:00Z"}).json()
    step("10 learner sees the reply", any(x["eventId"] == qid for x in rep.get("replies", rep if isinstance(rep, list) else [])), json.dumps(rep)[:100])

    # 11 --------------------------------------------------------------- v2 delta
    edit_one_sentence(code, " (v2)")
    approve_and_build(code)
    r = http.post(f"{STUDIO}/v1/classes/{code}/chapters/{CHAPTER}/publish", headers=TEACHER, json={"changelog": "Fixed a sentence"})
    step("11 publish v2", r.status_code == 201, r.text[:100])
    ch2 = http.get(f"{REGISTRY}/v1/classes/{code}").json()["chapters"][0]
    manifest2 = http.get(REGISTRY + ch2["manifestUrl"]).json()
    old = {f["path"]: f["sha256"] for f in manifest1["files"] if f["role"] == "client"}
    changed = sorted(p for p, h in ((f["path"], f["sha256"]) for f in manifest2["files"] if f["role"] == "client") if old.get(p) != h)
    step("11 v1 to v2 changes only content.json and the edited sentence's clip (plus the manifest)", ch2["version"] == 2 and changed == ["audio/p002.s01.standard.opus", "content.json"], str(changed))

    # 12 --------------------------------------------------------------- tamper
    bad = (ROOT / "contracts" / "fixtures" / "invalid-hash-mismatch.zip").read_bytes()
    r = http.post(f"{REGISTRY}/v1/packs", content=bad, headers={"Authorization": f"Bearer {os.environ.get('REGISTRY_ADMIN_TOKEN', 'dev-registry-admin')}", "Content-Type": "application/zip"})
    step("12 tampered pack rejected with hash_mismatch", r.status_code == 422 and r.json().get("code") == "hash_mismatch", r.text[:120])
    step("12 learner still on v2", http.get(f"{REGISTRY}/v1/classes/{code}").json()["chapters"][0]["version"] == 2)

    classes_and_textbooks(pdf)
    pages_and_restricted(pdf)

    print(f"\nALL {len(results)} CHECKS PASSED")


if __name__ == "__main__":
    main()
