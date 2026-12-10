#!/usr/bin/env python3
"""Tiny stdlib-only stand-ins for the services you depend on, so you never wait for another AI.

  python tools/stubs.py registry   [--pack-version 1|2]   # port 8103
  python tools/stubs.py tutor                              # port 8104
  python tools/stubs.py studio-public                      # port 8102 (POST /v1/events, GET replies)

They serve the golden fixture in contracts/fixtures. They are NOT implementations: do not copy their code into a service.
Test hooks (send as request headers): X-Stub-Fail: 429 | 503 on the tutor; the registry honours --pack-version.
"""
import argparse
import json
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

HERE = Path(__file__).resolve().parent
FX = HERE.parent / "contracts" / "fixtures"
sys.path.insert(0, str(HERE))

CHAPTER = "how-plants-make-food"
ARGS = None
SEEN_EVENTS = set()


def problem(h, status, code, title, extra=None, headers=None):
    body = {"type": f"urn:alp:problem:{code.replace('_', '-')}", "title": title, "status": status, "code": code}
    body.update(extra or {})
    send(h, status, json.dumps(body, ensure_ascii=False).encode(), "application/problem+json", headers)


def send(h, status, body: bytes, ctype="application/json", headers=None):
    h.send_response(status)
    h.send_header("Content-Type", ctype)
    h.send_header("Content-Length", str(len(body)))
    h.send_header("Access-Control-Allow-Origin", "*")
    h.send_header("Access-Control-Allow-Headers", "*")
    h.send_header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")
    for k, v in (headers or {}).items():
        h.send_header(k, v)
    h.end_headers()
    if h.command != "HEAD":
        h.wfile.write(body)


class Base(BaseHTTPRequestHandler):
    def log_message(self, fmt, *a):  # quiet
        sys.stderr.write("[stub] " + fmt % a + "\n")

    def do_OPTIONS(self):
        send(self, 204, b"")

    def body_json(self):
        n = int(self.headers.get("Content-Length", 0))
        return json.loads(self.rfile.read(n) or b"{}")


class Registry(BaseHTTPRequestHandler):
    log_message = Base.log_message
    do_OPTIONS = Base.do_OPTIONS

    def do_GET(self):
        path = urlparse(self.path).path
        v = ARGS.pack_version
        if path == "/v1/health":
            return send(self, 200, b'{"status":"ok"}')
        m = re.fullmatch(r"/v1/classes/([A-Z0-9]{6})", path)
        if m:
            if m.group(1) != "K7M2QX":
                return problem(self, 404, "not_found", "Unknown class")
            idx = json.loads((FX / "class-index.example.json").read_text(encoding="utf-8"))
            mf = json.loads((FX / f"golden-pack-v{v}" / "manifest.json").read_text(encoding="utf-8"))
            ch = idx["chapters"][0]
            prefix = f"/class-packs/K7M2QX/{CHAPTER}" if ARGS.layout == "class" else f"/packs/{CHAPTER}"
            ch["version"], ch["manifestUrl"] = v, f"{prefix}/{v}/manifest.json"
            ch["clientBytes"] = sum(f["bytes"] for f in mf["files"] if f["role"] == "client")
            return send(self, 200, json.dumps(idx, ensure_ascii=False).encode(), headers={"Cache-Control": "no-cache"})
        # Layout v1 (/packs/...) is always served; layout v2 (/class-packs/K7M2QX/...) serves the same golden files.
        m = re.fullmatch(r"/(?:packs|class-packs/K7M2QX)/([a-z0-9-]+)/(\d+)/(.+)", path)
        if m and ".." not in m.group(3):
            ch, ver, rel = m.groups()
            f = FX / f"golden-pack-v{ver}" / rel
            if ch != CHAPTER or not f.is_file() or rel == "embeddings.json":
                return problem(self, 404, "not_found", "No such file")
            data = f.read_bytes()
            ctype = {".json": "application/json", ".opus": "audio/ogg", ".svg": "image/svg+xml"}.get(f.suffix, "application/octet-stream")
            return send(self, 200, data, ctype, {"Cache-Control": "public, max-age=31536000, immutable", "Accept-Ranges": "bytes"})
        m = re.fullmatch(r"/internal/(?:packs|class-packs/K7M2QX)/([a-z0-9-]+)/(\d+)/(.+)", path)
        if m:
            if not self.headers.get("X-Service-Token"):
                return problem(self, 401, "unauthorized", "Missing X-Service-Token")
            f = FX / f"golden-pack-v{m.group(2)}" / m.group(3)
            if not f.is_file():
                return problem(self, 404, "not_found", "No such file")
            return send(self, 200, f.read_bytes(), "application/octet-stream")
        problem(self, 404, "not_found", "No such route")


class Tutor(BaseHTTPRequestHandler):
    log_message = Base.log_message
    do_OPTIONS = Base.do_OPTIONS

    def do_GET(self):
        if self.path == "/v1/health":
            return send(self, 200, b'{"status":"ok","provider":"fake"}')
        problem(self, 404, "not_found", "No such route")

    def do_POST(self):
        if self.path != "/v1/tutor/ask":
            return problem(self, 404, "not_found", "No such route")
        fail = self.headers.get("X-Stub-Fail")
        if fail == "429":
            return problem(self, 429, "quota_exhausted", "Tutor is busy", {"retryAfterSeconds": 30}, {"Retry-After": "30"})
        if fail == "503":
            return problem(self, 503, "upstream_unavailable", "Model unavailable")
        req = Base.body_json(self)
        from alp_schemas import errors_for  # noqa: E402
        import jsonschema
        from alp_schemas import load_registry
        v = jsonschema.Draft202012Validator({"$ref": "tutor.schema.json#/$defs/AskRequest"}, registry=load_registry())
        errs = [e.message for e in v.iter_errors(req)]
        if errs:
            return problem(self, 422, "validation_failed", "Invalid request", {"errors": [{"path": "(body)", "message": m} for m in errs[:5]]})
        ex = json.loads((FX / "tutor.example.json").read_text(encoding="utf-8"))
        out = ex["response"] if "क्लोरोफिल" in req["question"] or "chlorophyll" in req["question"].lower() else ex["responseNotGrounded"]
        send(self, 200, json.dumps(out, ensure_ascii=False).encode())


class StudioPublic(BaseHTTPRequestHandler):
    log_message = Base.log_message
    do_OPTIONS = Base.do_OPTIONS

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/v1/health":
            return send(self, 200, b'{"status":"ok"}')
        if re.fullmatch(r"/v1/public/classes/[A-Z0-9]{6}/replies", u.path):
            q = parse_qs(u.query)
            if "learnerId" not in q:
                return problem(self, 422, "validation_failed", "learnerId is required")
            esc = json.loads((FX / "events.example.json").read_text(encoding="utf-8"))["events"][2]["eventId"]
            body = {"replies": [{"eventId": esc, "text": "रात में पौधे साँस लेते हैं। हम अगली कक्षा में इसे देखेंगे।", "repliedAt": "2026-12-06T12:00:00Z"}]}
            return send(self, 200, json.dumps(body, ensure_ascii=False).encode())
        problem(self, 404, "not_found", "No such route")

    def do_POST(self):
        if self.path != "/v1/events":
            return problem(self, 404, "not_found", "No such route")
        from alp_schemas import errors_for
        body = Base.body_json(self)
        evs = body.get("events", [])
        if not isinstance(evs, list) or not 1 <= len(evs) <= 50:
            return problem(self, 422, "validation_failed", "events must contain 1 to 50 items")
        acc = dup = 0
        rej = []
        for e in evs:
            errs = errors_for("event.schema.json", e)
            if errs:
                rej.append({"eventId": str(e.get("eventId")), "reason": errs[0]})
            elif e["eventId"] in SEEN_EVENTS:
                dup += 1
            else:
                SEEN_EVENTS.add(e["eventId"])
                acc += 1
        send(self, 202, json.dumps({"accepted": acc, "duplicates": dup, "rejected": rej}, ensure_ascii=False).encode())


def main():
    global ARGS
    ap = argparse.ArgumentParser()
    ap.add_argument("service", choices=["registry", "tutor", "studio-public"])
    ap.add_argument("--port", type=int)
    ap.add_argument("--pack-version", type=int, default=1, choices=[1, 2])
    ap.add_argument("--layout", default="v1", choices=["v1", "class"], help="manifestUrl in the class index: /packs (v1) or /class-packs (v2)")
    ARGS = ap.parse_args()
    handler, port = {"registry": (Registry, 8103), "tutor": (Tutor, 8104), "studio-public": (StudioPublic, 8102)}[ARGS.service]
    port = ARGS.port or port
    print(f"stub {ARGS.service} on http://localhost:{port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()


if __name__ == "__main__":
    main()
