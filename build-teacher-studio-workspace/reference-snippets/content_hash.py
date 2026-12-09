import hashlib


def content_hash(files):
    """files: list of dicts with 'path' and 'sha256' (every file except manifest.json)."""
    h = hashlib.sha256()
    for f in sorted(files, key=lambda x: x["path"]):
        h.update(f"{f['path']}\n{f['sha256']}\n".encode("utf-8"))
    return h.hexdigest()
