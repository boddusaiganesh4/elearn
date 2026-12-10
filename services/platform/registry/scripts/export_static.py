#!/usr/bin/env python3
"""Export everything a static host needs to serve the registry's public read routes.

    python scripts/export_static.py <outdir> [--data-dir ./data/registry]

Writes:
  packs/<chapterId>/<version>/manifest.json and every role=client file   (never role=server files)
  class-packs/<CODE>/<chapterId>/<version>/...                           (layout v2, same rule)
  v1/classes/<CODE>                                                      (class index JSON, no extension)
  _headers                                                               (Cloudflare Pages: content types and caching)

embeddings.json stays on the registry server; the tutor-gateway reads it through the internal route.
Host limits to check before publishing (verify the current numbers on the host's documentation page):
Cloudflare Pages allows 25 MiB per file and 20,000 files per site on the free plan.
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
from pathlib import Path

MAX_FILE_BYTES = 25 * 1024 * 1024
MAX_FILES = 20_000
HEADERS_FILE = """/v1/classes/*
  Content-Type: application/json
  Cache-Control: no-cache

/packs/*
  Cache-Control: public, max-age=31536000, immutable

/class-packs/*
  Cache-Control: public, max-age=31536000, immutable
"""


def export(data_dir: Path, outdir: Path) -> dict[str, int]:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from app.storage import Storage  # noqa: PLC0415 - needs the sys.path entry above

    storage = Storage(data_dir)
    storage.classes_dir.mkdir(parents=True, exist_ok=True)
    storage.packs_dir.mkdir(parents=True, exist_ok=True)
    if outdir.exists():
        shutil.rmtree(outdir)
    outdir.mkdir(parents=True)
    counts = {"files": 0, "classes": 0, "tooLarge": 0}
    for pack in storage.all_packs():
        target = outdir / pack.url_prefix.lstrip("/")
        names = ["manifest.json"] + [p for p, f in pack.files.items() if f["role"] == "client"]
        for name in names:
            destination = target / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(pack.directory / name, destination)
            counts["files"] += 1
            if destination.stat().st_size > MAX_FILE_BYTES:
                counts["tooLarge"] += 1
                print(f"WARNING {destination.relative_to(outdir)} is over 25 MiB", file=sys.stderr)
    classes_out = outdir / "v1" / "classes"
    classes_out.mkdir(parents=True, exist_ok=True)
    for code in storage.all_class_codes():
        shutil.copyfile(storage.classes_dir / f"{code}.json", classes_out / code)
        counts["classes"] += 1
        counts["files"] += 1
    (outdir / "_headers").write_text(HEADERS_FILE, encoding="utf-8")
    if counts["files"] > MAX_FILES:
        print(f"WARNING {counts['files']} files is over the {MAX_FILES} file limit of the free plan", file=sys.stderr)
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("outdir", type=Path)
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("DATA_DIR", "./data/registry")))
    args = parser.parse_args()
    counts = export(args.data_dir.resolve(), args.outdir.resolve())
    print(f"exported {counts['files']} files and {counts['classes']} class index(es) to {args.outdir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
