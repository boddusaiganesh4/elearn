# Platform: registry, tutor-gateway, eval, CI (AI-3)

| Part | What it does | Port |
|---|---|---|
| `registry/` | Stores chapter packs immutably, validates uploads, serves packs to phones (ETag, Range, gzip for JSON), keeps class indexes. | 8103 |
| `tutor-gateway/` | Answers a learner's question strictly from the approved chapter, cites paragraph ids, degrades to 429/503 problems. | 8104 |
| `eval/` | Scripts that turn the project's claims into numbers (chrF++, WER, tutor grounding, comprehension, screen-reader tasks). | none |
| `../../.github/workflows/ci.yml` | Contracts, every lane's lint and tests, and a platform smoke run. | none |

The contracts are in `contracts/openapi/registry.yaml` and `contracts/openapi/tutor-gateway.yaml`. Nothing here imports another service's code.

## Requirements

Python 3.11+. The services expect the repository layout: `tools/validate_pack.py` (the registry runs it on every upload) and
`contracts/schemas/` (the gateway validates requests against them) must sit above `services/`. If you deploy a service outside the
repository, copy those two folders next to it and set `ALP_REPO_ROOT` to their parent folder.

## Run (from a clean checkout)

```bash
git clone https://github.com/boddusaiganesh4/elearn.git && cd elearn
python3 -m venv .venv && . .venv/bin/activate

# registry on 8103
pip install -r tools/requirements.txt -e "services/platform/registry[dev]"
cd services/platform/registry && cp .env.example .env && python -m app          # keep this terminal open
curl localhost:8103/v1/health                                                    # {"status":"ok"}

# tutor-gateway on 8104 (second terminal, same venv)
pip install -e "services/platform/tutor-gateway[dev]"
cd services/platform/tutor-gateway && cp .env.example .env && python -m app
curl localhost:8104/v1/health                                                    # {"status":"ok","provider":"fake"}
```

`python -m app` reads `.env` in the current folder (variables already set in the environment win). `LLM_PROVIDER=fake` is the default
and needs no key. For real answers set `LLM_PROVIDER=gemini` and `GEMINI_API_KEY` in the gateway's environment (server side only).

Publish the golden sample into a running registry and ask a question:

```bash
curl -X POST localhost:8103/v1/packs -H "Authorization: Bearer dev-registry-admin" \
     -H "Content-Type: application/zip" --data-binary @contracts/fixtures/golden-pack-v1.zip
curl -X PUT localhost:8103/v1/classes/K7M2QX -H "Authorization: Bearer dev-registry-admin" -H "Content-Type: application/json" \
     -d '{"name":"Class 10 Science","subject":"Science","grade":10,"language":"hi"}'
curl -X PUT localhost:8103/v1/classes/K7M2QX/chapters/how-plants-make-food -H "Authorization: Bearer dev-registry-admin" \
     -H "Content-Type: application/json" -d '{"version":1}'
curl -X POST localhost:8104/v1/tutor/ask -H "Content-Type: application/json" -d \
 '{"classCode":"K7M2QX","chapterId":"how-plants-make-food","chapterVersion":1,"question":"What is chlorophyll?","mode":"new_to_this","readingLevel":"simple"}'
```

Or run everything above automatically, with both services as real processes: `python services/platform/scripts/smoke.py`.

## Test

```bash
cd services/platform/registry      && pytest && ruff check .
cd services/platform/tutor-gateway && pytest && ruff check .
cd services/platform/eval          && pip install -r requirements.txt && pytest && ruff check .
```

## Static export (free static hosting)

```bash
cd services/platform/registry && python scripts/export_static.py ./site --data-dir ./data/registry
```

Writes `packs/<chapter>/<version>/` (manifest and client files only), `v1/classes/<CODE>` and a Cloudflare Pages `_headers` file.
Embeddings never leave the registry server. Check the host's current limits before publishing (the script warns at 25 MiB per file and
20,000 files, the numbers given in the brief).

## Environment variables

Registry: `PORT`, `DATA_DIR`, `CORS_ORIGINS`, `REGISTRY_ADMIN_TOKEN`, `SERVICE_TOKEN`, `REGISTRY_STRICT`, `MAX_PACK_MB`.
Tutor-gateway: `PORT`, `CORS_ORIGINS`, `REGISTRY_URL`, `SERVICE_TOKEN`, `LLM_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL_TUTOR`,
`GEMINI_MODEL_EMBED`, `DAILY_REQUEST_BUDGET`, `MIN_SIMILARITY`, `TUTOR_RATE_CLASS_PER_MIN`, `TUTOR_RATE_IP_PER_MIN`, `FAKE_QUOTA_AFTER`.
Both also accept the optional `ALP_REPO_ROOT`. Each `.env.example` lists exactly what that service reads.

## How the pieces behave (short)

- Upload: `POST /v1/packs` extracts the zip safely (no `..`, absolute paths, symlinks, duplicates, zip bombs), runs
  `tools/validate_pack.py --strict`, then stores atomically. Version must be highest stored + 1; the same version with the same
  `contentHash` is `200`; a different hash is `409`. Hash or size problems are `422 hash_mismatch`, anything else `422 schema_mismatch`.
- Files: only paths in the manifest, ETag = file sha256, immutable caching, single `Range` requests, `role: server` files are `404`
  publicly and `200` on `/internal/...` with `X-Service-Token`.
- Tutor: lexical or semantic retrieval, at most 4 paragraphs, refuse without a model call when nothing is relevant, drop invented
  paragraph ids, check the answer's script, 24 h answer cache, token-bucket rate limits and a daily budget (429 with `Retry-After`).
- Logs are JSON lines. Question text is never logged, only a short hash.
- Both services answer `GET /v1/metrics` with request counts and timings in Prometheus text (no ids). Do not publish it; the
  Caddyfile in `deploy/` blocks it.
