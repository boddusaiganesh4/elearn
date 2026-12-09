#!/usr/bin/env python3
"""Write a plain-text PDF from the golden pack's English source sentences (stdlib only).

Used for the E2E scenario: with LLM_PROVIDER=fake the pipeline returns the golden Hindi only when the
input matches the golden chapter text, so the sample PDF must carry exactly those source sentences.
Usage: python tools/make_sample_pdf.py [out.pdf]   (default contracts/fixtures/sample-chapter.pdf)
"""
import json, sys, textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
content = json.loads((ROOT / "contracts/fixtures/golden-pack-v1/content.json").read_text(encoding="utf-8"))

def esc(s: str) -> str:
    return s.encode("latin-1", "replace").decode("latin-1").replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

pages, lines = [], []
for p in content["paragraphs"]:
    text = " ".join(s["source"] for s in p["sentences"])
    size = 16 if p.get("kind") == "heading" else 11
    width = 60 if size == 11 else 40
    for ln in textwrap.wrap(text, width) or [""]:
        lines.append((size, ln))
    lines.append((11, ""))
    if len(lines) > 38:
        pages.append(lines); lines = []
if lines:
    pages.append(lines)

objs = []
def add(b): objs.append(b); return len(objs)
add(b"<< /Type /Catalog /Pages 2 0 R >>")
add(b"")  # pages placeholder
font = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
kids = []
for pg in pages:
    y, ops = 790, ["BT"]
    for size, ln in pg:
        ops.append(f"/F1 {size} Tf 1 0 0 1 56 {y} Tm ({esc(ln)}) Tj")
        y -= size + 6
    ops.append("ET")
    stream = "\n".join(ops).encode("latin-1")
    c = add(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
    pn = add(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 {font} 0 R >> >> /Contents {c} 0 R >>".encode())
    kids.append(pn)
objs[1] = f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {len(kids)} >>".encode()

out = bytearray(b"%PDF-1.4\n"); offs = []
for i, o in enumerate(objs, 1):
    offs.append(len(out)); out += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
x = len(out)
out += f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n".encode()
for o in offs: out += f"{o:010d} 00000 n \n".encode()
out += f"trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n".encode()
dest = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "contracts/fixtures/sample-chapter.pdf"
dest.write_bytes(bytes(out)); print("wrote", dest, f"({len(pages)} page(s))")
