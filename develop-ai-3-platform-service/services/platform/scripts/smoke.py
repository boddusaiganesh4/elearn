#!/usr/bin/env python3
"""End-to-end smoke run: starts the real registry and tutor-gateway as processes and walks the handshake.

    python services/platform/scripts/smoke.py [--registry-port 8103] [--gateway-port 8104]

Needs both services' dependencies installed in the Python that runs this script. Uses LLM_PROVIDER=fake and the
golden sample packs from contracts/fixtures. Exit code 0 only when every check passed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

PLATFORM = Path(__file__).resolve().parents[1]
ROOT = Path(os.environ["ALP_REPO_ROOT"]).resolve() if os.environ.get("ALP_REPO_ROOT") else PLATFORM.parents[1]
FIXTURES = ROOT / "contracts" / "fixtures"
ADMIN = {"Authorization": "Bearer smoke-admin"}
CHAPTER, CODE = "how-plants-make-food", "K7M2QX"
failures: list[str] = []


def check(label: str, ok: bool, detail: str = "") -> None:
    print(f"{'ok  ' if ok else 'FAIL'} {label}{(' - ' + detail) if detail and not ok else ''}")
    if not ok:
        failures.append(label)


def start(service: str, port: int, env: dict[str, str]) -> subprocess.Popen[bytes]:
    full = {**os.environ, **env, "PORT": str(port), "ALP_REPO_ROOT": str(ROOT)}
    return subprocess.Popen([sys.executable, "-m", "app"], cwd=PLATFORM / service, env=full, stdout=subprocess.DEVNULL)


def wait_healthy(base: str) -> None:
    for _ in range(100):
        try:
            if httpx.get(f"{base}/v1/health", timeout=1).status_code == 200:
                return
        except httpx.HTTPError:
            time.sleep(0.1)
    raise SystemExit(f"{base} did not become healthy")


def registry_checks(reg: str) -> None:
    pack = lambda v: (FIXTURES / f"golden-pack-v{v}.zip").read_bytes()  # noqa: E731
    check("upload golden v1 -> 201", httpx.post(f"{reg}/v1/packs", content=pack(1), headers=ADMIN).status_code == 201)
    check("upload golden v1 again -> 200", httpx.post(f"{reg}/v1/packs", content=pack(1), headers=ADMIN).status_code == 200)
    check("upload golden v2 -> 201", httpx.post(f"{reg}/v1/packs", content=pack(2), headers=ADMIN).status_code == 201)
    bad = httpx.post(f"{reg}/v1/packs", content=(FIXTURES / "invalid-hash-mismatch.zip").read_bytes(), headers=ADMIN)
    check("tampered zip -> 422 hash_mismatch", bad.status_code == 422 and bad.json()["code"] == "hash_mismatch")
    check("no token -> 401", httpx.post(f"{reg}/v1/packs", content=pack(1)).status_code == 401)
    body = {"name": "Class 10 Science", "subject": "Science", "grade": 10, "language": "hi", "teacherName": "Mrs. Lakshmi"}
    check("create class", httpx.put(f"{reg}/v1/classes/{CODE}", json=body, headers=ADMIN).status_code == 200)
    assign = httpx.put(f"{reg}/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 1}, headers=ADMIN)
    check("assign v1", assign.status_code == 200)

    index = httpx.get(f"{reg}/v1/classes/{CODE}")
    check("class index has strong ETag and no-cache", index.headers["etag"].startswith('"') and index.headers["cache-control"] == "no-cache")
    check("class index 304", httpx.get(f"{reg}/v1/classes/{CODE}", headers={"If-None-Match": index.headers["etag"]}).status_code == 304)

    def install(installed: dict[str, str]) -> dict[str, str]:
        chapter = httpx.get(f"{reg}/v1/classes/{CODE}").json()["chapters"][0]
        manifest = httpx.get(reg + chapter["manifestUrl"]).json()
        fetched = {}
        for entry in manifest["files"]:
            if entry["role"] == "client" and installed.get(entry["path"]) != entry["sha256"]:
                data = httpx.get(f"{reg}/packs/{CHAPTER}/{chapter['version']}/{entry['path']}").content
                assert hashlib.sha256(data).hexdigest() == entry["sha256"], entry["path"]
                fetched[entry["path"]] = entry["sha256"]
        return fetched

    first = install({})
    check("learner installs v1 (every client file verified)", "content.json" in first and "embeddings.json" not in first)
    httpx.put(f"{reg}/v1/classes/{CODE}/chapters/{CHAPTER}", json={"version": 2, "changelog": "typo"}, headers=ADMIN)
    check("v1 -> v2 downloads exactly content.json", list(install(first)) == ["content.json"])

    url = f"{reg}/packs/{CHAPTER}/1/audio.json"
    full = httpx.get(url, headers={"Accept-Encoding": "identity"}).content
    part1 = httpx.get(url, headers={"Range": "bytes=0-499", "Accept-Encoding": "identity"})
    part2 = httpx.get(url, headers={"Range": "bytes=500-", "Accept-Encoding": "identity"})
    check("Range: interrupted download resumes", part1.status_code == 206 and part2.status_code == 206 and part1.content + part2.content == full)
    check("server file hidden on public route", httpx.get(f"{reg}/packs/{CHAPTER}/1/embeddings.json").status_code == 404)
    internal = f"{reg}/internal/packs/{CHAPTER}/1/embeddings.json"
    check("internal route needs the token", httpx.get(internal).status_code == 401
          and httpx.get(internal, headers={"X-Service-Token": "smoke-service"}).status_code == 200)


def tutor_checks(gw: str) -> None:
    def ask(question: str, **extra: object) -> httpx.Response:
        body = {"classCode": CODE, "chapterId": CHAPTER, "chapterVersion": 1, "question": question, "mode": "new_to_this",
                "readingLevel": "simple", "history": [], **extra}
        return httpx.post(f"{gw}/v1/tutor/ask", json=body, timeout=30)

    grounded = ask("क्लोरोफिल क्या है?").json()
    check("tutor: chlorophyll question grounded, cites p003", grounded["grounded"] and grounded["paragraphIds"] == ["p003"])
    refused = ask("Who won the cricket world cup in 2011?").json()
    check("tutor: out-of-chapter question -> grounded=false, canEscalate", refused["grounded"] is False and refused["canEscalate"])
    check("tutor: guided_hints returns a hint", ask("क्लोरोफिल क्या है?", mode="guided_hints").json()["answer"].startswith("[hint]"))
    check("tutor: bad request -> 422", ask("").status_code == 422)
    check("tutor: unknown class -> 404", httpx.post(f"{gw}/v1/tutor/ask", json={
        "classCode": "ZZZZZZ", "chapterId": CHAPTER, "chapterVersion": 1, "question": "x", "mode": "new_to_this",
        "readingLevel": "simple"}).status_code == 404)

    sys.path.insert(0, str(PLATFORM / "eval" / "scripts"))
    import tutor_eval  # noqa: PLC0415 - path set just above
    from common import read_jsonl  # noqa: PLC0415

    args = argparse.Namespace(url=gw, class_code=CODE, chapter_id=CHAPTER, chapter_version=1, mode="new_to_this",
                              reading_level="simple")
    with httpx.Client(timeout=30) as client:
        result = tutor_eval.run(read_jsonl(PLATFORM / "eval" / "templates" / "tutor_questions.jsonl"),
                                tutor_eval.make_asker(args, client))
    check("eval/tutor_eval.py on the template: accuracy 1.0, refusal 1.0",
          result["groundedAccuracy"] == 1.0 and result["refusal"]["correctRate"] == 1.0, json.dumps(result)[:200])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--registry-port", type=int, default=8103)
    parser.add_argument("--gateway-port", type=int, default=8104)
    args = parser.parse_args()
    reg, gw = f"http://127.0.0.1:{args.registry_port}", f"http://127.0.0.1:{args.gateway_port}"
    with tempfile.TemporaryDirectory() as data:
        procs = [start("registry", args.registry_port, {"DATA_DIR": data, "REGISTRY_ADMIN_TOKEN": "smoke-admin",
                                                        "SERVICE_TOKEN": "smoke-service"}),
                 start("tutor-gateway", args.gateway_port, {"REGISTRY_URL": reg, "SERVICE_TOKEN": "smoke-service",
                                                            "LLM_PROVIDER": "fake"})]
        try:
            wait_healthy(reg)
            wait_healthy(gw)
            registry_checks(reg)
            tutor_checks(gw)
        finally:
            for proc in procs:
                proc.terminate()
                proc.wait(timeout=10)
    print(f"\n{'ALL CHECKS PASSED' if not failures else str(len(failures)) + ' CHECK(S) FAILED'}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
