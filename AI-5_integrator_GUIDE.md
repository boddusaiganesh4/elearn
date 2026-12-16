# INTEGRATOR GUIDE (optional 5th file)

Give this file to a fifth AI, or follow it yourself. It is for **after** the four builders (AI-1 pipeline, AI-2 studio, AI-3 platform, AI-4 learner) have finished. The four builders never see this file, and you do not need their briefs: you test their finished services against each other.

## Your assignment

1. Fetch the four branches (`ai-1-pipeline`, `ai-2-studio`, `ai-3-platform`, `ai-4-learner`) of https://github.com/boddusaiganesh4/easylearn.git and merge them into one integration branch in the merge order below (each branch should touch only its own `services/<lane>/` folder, plus `.github/workflows/ci.yml` for AI-3; check with a diff of file names against the default branch and hand back any branch that touches anything else). Collect the four finished service folders (`services/pipeline/`, `services/studio/`, `services/platform/`, `services/learner/`) into one repository. Each builder also extracted the identical contracts archive (`contracts/`, `tools/`); they must be byte-identical across the four, so check with a hash of the `contracts/` and `tools/` folders from each AI. If they differ, one AI edited a contract: find it (`git diff` or `diff -r`) and restore the original from any untouched copy, then raise it with that lane.
2. Read each `HANDOFF.md` and `CHANGE-REQUESTS.md` in the service folders. Accept or reject each change request with a one-line reason; apply accepted ones to `contracts/` yourself (additive and optional changes only), then tell the affected lanes.
3. Check the two web apps against the UI direction in the last reference section (NotebookLM-style three panels, citation chips, docked player, light and dark themes) using the screenshots each UI lane saved in the `screenshots/` folder inside its service folder; hand back anything that deviates.
4. Merge, start all services with the fake provider, run the end-to-end scenario below, and fill the integration checklist with **real** results.
5. For every failure say which lane owns it and give the exact command and output. Do not fix another lane's code yourself; hand it back with the second-round prompt at the end.

Rules: never edit a service folder you did not build; never claim a check passed unless you ran it; report small sample sizes honestly.

## Order of merge
platform, then pipeline, then studio, then learner. A conflict means a lane crossed a boundary: do not resolve by editing; hand it back.

## Where the four briefs came from
The builders' briefs (in `briefs/`) hold the sections not repeated here (Ref 01 product brief, Ref 05 Gemini, Ref 06 to 09 lane specs, Ref 10 accessibility); open the relevant brief when a section below points to one.

Ports: pipeline 8101, studio-api 8102, registry 8103, tutor-gateway 8104, studio-web 5102, learner-pwa 5105. Environment variables and conventions are in the architecture section below.



---

<!-- begin Ref 00 extract -->

# Ref 00. System map

## What is being built (one paragraph)

A teacher uploads a textbook chapter. A pipeline translates and simplifies it into the learner's language, builds a mind map, flashcards, quiz, glossary and audio, and the teacher reviews and approves it. The approved chapter is published as a versioned, hash-checked **pack**. A learner joins with a class code, downloads the pack to a cheap phone, and studies it offline: three reading levels, audio read-along, mind map, quiz, and a tutor that answers only from the chapter. Events flow back to the teacher as append-only, anonymous records.

## The four AI lanes

| AI | Lane | Folder | Reads first | Runs on |
|---|---|---|---|---|
| **AI-1** | Pipeline (Python): ingest, translate, verify, generate, audio, pack builder | `services/pipeline/` | Ref 06 | port 8101 |
| **AI-2** | Studio (teacher): API (Python) and web app (React) | `services/studio/` (`api/`, `web/`) | Ref 07 | ports 8102, 5102 |
| **AI-3** | Platform: registry, tutor-gateway, evaluation harness, CI | `services/platform/` (`registry/`, `tutor-gateway/`, `eval/`), `.github/workflows/` | Ref 08 | ports 8103, 8104 |
| **AI-4** | Learner PWA (React, offline-first) | `services/learner/` | Ref 09 | port 5105 |


## Who talks to whom

```
 teacher browser ──► studio-web ──► studio-api ──► pipeline        (draft job, build job)
                                         │
                                         └──────► registry         (upload pack, assign to class)

 learner phone ──► learner PWA ──► registry        (class index, pack files)
                              ├──► tutor-gateway   (online questions) ──► registry (chapter + embeddings), Gemini
                              └──► studio-api      (events up, teacher replies down)
```

Every arrow is an HTTP call defined in `contracts/openapi/`. There are no other arrows.



---

<!-- Ref 02 -->

# Ref 02. Architecture and service map (shared reference)

Everything here is binding. If a service doc disagrees with this page, this page wins; report the conflict in `CHANGE-REQUESTS.md` in your service folder.

## 1. Services, ports, owners

| Service | Lang | Port | Owner | Public to learners? | Data store |
|---|---|---|---|---|---|
| `pipeline` | Python (FastAPI) | **8101** | AI-1 | no | SQLite job table + files in `DATA_DIR` |
| `studio-api` | Python (FastAPI) | **8102** | AI-2 | only `/v1/events` and `/v1/public/...` | SQLite |
| `registry` | Python (FastAPI) | **8103** | AI-3 | yes (read-only routes) | files in `DATA_DIR` |
| `tutor-gateway` | Python (FastAPI) | **8104** | AI-3 | yes | in-memory caches |
| `studio-web` | React + Vite | **5102** | AI-2 | no | none |
| `learner-pwa` | React + Vite PWA | **5105** | AI-4 | yes | IndexedDB on the device |

Local origins for CORS: `http://localhost:5102` and `http://localhost:5105`.

## 2. Data flows (the only ones that exist)

**A. Create class.** studio-web → `POST studio-api /v1/classes` → studio-api generates `classCode` → `PUT registry /v1/classes/{classCode}` → returns `Class`. If the registry call fails, return 503 and store nothing.

**B. Sources.** `POST studio-api …/sources` (multipart) → studio-api forwards the file to `POST pipeline /v1/sources` → stores `sourceId` on the chapter.

**C. Draft.** `POST studio-api …/draft/generate` → `POST pipeline /v1/jobs {kind:"draft"}` → studio-api polls `GET pipeline /v1/jobs/{jobId}` every 2 s while the chapter is `drafting` → on `succeeded`, `GET pipeline /v1/drafts/{draftId}` and store it as revision 1 → chapter becomes `draft_ready`.

**D. Review.** Teacher acquires the lock, edits, saves with `If-Match` and `X-Lock-Holder`. Each save increments `revision`.

**E. Approve.** `POST …/approve` sets `review.status = approved`. Blocked while an unresolved flag of kind `number_mismatch`, `equation_mismatch` or `missing_citation` exists.

**F. Build.** `POST …/build` → `POST pipeline /v1/jobs {kind:"build", version, draft, license}` → polling as in C → chapter `built`. `version` = `(publishedVersion ?? 0) + 1`.

**G. Publish.** `POST …/publish` → `GET pipeline /v1/jobs/{jobId}/artifact` (zip) → `POST registry /v1/packs` → `PUT registry /v1/classes/{classCode}/chapters/{chapterId}` → chapter `published`.

**H. Learner install and update.** `GET registry /v1/classes/{classCode}` → `GET registry <manifestUrl>` → fetch only `role: client` files whose `sha256` differs from the installed copy → verify each hash → swap the installed version atomically.

**I. Learner events.** Only if the learner turned on "Share progress with teacher" (default off; `question_escalated` needs its own per-question consent), the app queues events locally → `POST studio-api /v1/events` in batches ≤ 50 → replays are harmless because `eventId` is unique.

**J. Teacher replies.** Teacher: `POST studio-api …/questions/{eventId}/reply`. Learner app: `GET studio-api /v1/public/classes/{classCode}/replies?learnerId=…&since=…`.

**K. Live tutor.** learner → `POST tutor-gateway /v1/tutor/ask` → gateway loads `content.json` from the registry public path and `embeddings.json` from `/internal/packs/...` with `X-Service-Token` → retrieves → calls Gemini → validates → answers.

## 3. State machines

**Chapter project (studio-api):**
`created → sources_added → drafting → draft_ready → in_review → approved → building → built → published`; `failed` is reachable from `drafting` and `building` and returns to `sources_added` / `approved` on retry. After `published`, editing the draft returns it to `in_review` and the next publish creates version + 1.

**Pipeline job:** `queued → running → succeeded | failed | cancelled`, and `running ↔ paused_quota`. `stage` advances `extract → ids → translate → verify → generate` for draft jobs and `audio → embed → package → done` for build jobs.

**Learner pack install:** `none → downloading → verifying → installed`; an interrupted download resumes per file; a failed verification deletes the staged files and keeps the previously installed version.

## 4. Shared conventions (violating any of these breaks integration)

| Topic | Rule |
|---|---|
| JSON keys | **camelCase** everywhere on the wire and in files. Python code uses snake_case internally and must serialise with a camelCase alias generator (pydantic `alias_generator=to_camel`, `populate_by_name=True`, and `model_dump(by_alias=True)`). |
| Text | UTF-8, Unicode **NFC** normalised. Normalise all text at ingest and again before writing a pack file. Never strip or convert zero-width joiners (ZWJ/ZWNJ), which Indic scripts need. |
| Time | RFC 3339 UTC with `Z`, for example `2026-12-06T10:30:00Z`. Never local time. |
| Ids | `chapterId`, term ids, node ids, card ids, quiz ids: `Slug`. Paragraph `p001`, sentence `p001.s01`. Events: ULID. Learner: 16 hex chars. Class code: 6 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`. IDs are minted once and never renumbered. |
| Languages | `en` for source; target is one of `hi kn ta te mr bn gu ml or pa as`. Put `lang="…"` on every text element in the UI. |
| Versions | URL prefix `/v1`; `schemaVersion: "1.0"` in every file. Pack `version` is an integer that rises by exactly 1 per publish. |
| Hashes | sha256, lowercase hex. `contentHash` algorithm is in `manifest.schema.json`. |
| Errors | RFC 9457 `application/problem+json`; always include `code` from the enum. Clients branch on `code`, never on text. |
| Pagination | None in v1; lists are small. |
| Idempotency | Job creation: `idempotencyKey`. Events: `eventId`. Pack upload: same version + same `contentHash` returns 200. |
| Request ids | Accept `X-Request-Id`; generate one if missing; echo it in the response and in every log line. |
| Timeouts | Service-to-service HTTP: connect 3 s, read 10 s (pipeline artifact download: 120 s). Learner → tutor: 20 s. Retry only idempotent calls, 3 tries, exponential backoff 0.5 s, 1 s, 2 s with jitter. |
| Logging | JSON lines on stdout: `ts, level, service, requestId, msg`. No question text, no API keys, no bearer tokens. |
| Health | Every service: `GET /v1/health` returns `{"status":"ok"}` (plus fields in its contract). |

## 5. Environment variables (exact names)

| Var | Used by | Default (dev) | Meaning |
|---|---|---|---|
| `PORT` | all services | service port above | listen port |
| `DATA_DIR` | pipeline, studio-api, registry | `./data/<service>` | persistent files |
| `CORS_ORIGINS` | studio-api, registry, tutor-gateway | `http://localhost:5102,http://localhost:5105` | comma-separated |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | studio-api | `admin@elearn.local` / `elearn-admin` (local only) | first admin account; required with `STUDIO_MODE=production` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | studio-api | unset (emails printed locally) | password-reset email (Gmail: App Password) |
| `REGISTRY_URL` | studio-api, tutor-gateway | `http://localhost:8103` | |
| `REGISTRY_ADMIN_TOKEN` | registry, studio-api | `dev-registry-admin` | bearer for registry writes |
| `SERVICE_TOKEN` | registry, tutor-gateway | `dev-service-token` | `X-Service-Token` for `/internal/...` |
| `PIPELINE_URL` | studio-api | `http://localhost:8101` | |
| `LLM_PROVIDER` | pipeline (`gemini\|local\|fake`), tutor-gateway (`gemini\|fake`) | `fake` | never chosen per request |
| `GEMINI_API_KEY` | pipeline, tutor-gateway | empty | server-side only |
| `GEMINI_MODEL_BULK` | pipeline | `gemini-3.1-flash-lite` | translate, simplify, study material |
| `GEMINI_MODEL_HARD` | pipeline | `gemini-3.5-flash` | vision pages, verification |
| `GEMINI_MODEL_TTS` | pipeline | `gemini-3.8-flash-lite-tts` | per-sentence audio |
| `GEMINI_MODEL_EMBED` | pipeline, tutor-gateway | `gemini-embedding-2` | 768 dimensions |
| `GEMINI_MODEL_TUTOR` | tutor-gateway | `gemini-3.1-flash-lite` | live answers |
| `DAILY_REQUEST_BUDGET` | pipeline, tutor-gateway | `400` / `300` | self-imposed cap per day, below the real limit |
| `MAX_UPLOAD_MB` | pipeline, studio-api | `50` | Gemini PDF limit is 50 MB |
| `ENGLISH_STUDY` | pipeline | `1` | also write English versions of the study material into the draft (studio's English switch); `0` skips it |
| `REGISTRY_STRICT` | registry | `true` | run `validate_pack.py --strict` on upload |
| `MAX_PACK_MB` | registry | `100` | upload size cap for `POST /v1/packs` (413 above) |
| `MIN_SIMILARITY` | tutor-gateway | `0.55` | retrieval threshold; calibrate on the real chapter (Ref 05) |
| `TUTOR_RATE_CLASS_PER_MIN` | tutor-gateway | `20` | per class code |
| `TUTOR_RATE_IP_PER_MIN` | tutor-gateway | `30` | per client IP |
| `FAKE_QUOTA_AFTER` | pipeline, tutor-gateway (fake provider only) | unset | request n+1 raises `QuotaExhausted`; for tests |
| `VITE_STUDIO_API_URL` | studio-web | `http://localhost:8102` | build-time |
| `VITE_REGISTRY_URL` | learner-pwa | `http://localhost:8103` | build-time |
| `VITE_TUTOR_URL` | learner-pwa | `http://localhost:8104` | build-time |
| `VITE_EVENTS_URL` | learner-pwa | `http://localhost:8102` | studio-api origin for `/v1/events` |

Model IDs are **defaults to be verified in Google AI Studio** (Ref 05). They live only in env vars, never in code.

Each service ships a `.env.example` with exactly the variables it reads.

## 6. Storage layouts

**Registry (`DATA_DIR/registry`)**
```
classes/{classCode}.json                 ClassIndex (class-index.schema.json)
packs/{chapterId}/{version}/manifest.json
packs/{chapterId}/{version}/{every file listed in the manifest}
```
Write files to a temp directory and rename into place; never expose a half-written pack.

**Pipeline (`DATA_DIR/pipeline`)**
```
sources/{sourceId}/original.pdf, meta.json
jobs/{jobId}/job.json, stage-*.json (checkpoints), llm-cache/
drafts/{draftId}.json
artifacts/{jobId}.zip
```

**Studio (`DATA_DIR/studio`)** one SQLite file `studio.db`: `classes`, `chapters`, `drafts` (latest + history of revisions), `locks`, `events` (unique `event_id`), `replies`.

**Learner (IndexedDB)** database `alp`: `meta`, `classes`, `packs` (parsed JSON by chapterId+version), `blobs` (audio, media), `progress`, `outbox`, `replies`, `settings`.

## 7. Security model (v1, honest)

- Everyone (admins, teachers, reviewers, students) signs in with an email address and a password. Sessions are random tokens stored hashed: an HttpOnly cookie for studio-web, a bearer token for the learner app. Admins create accounts at `/admin`.
- Registry public reads need no auth. **Packs are public by URL**, so never put licensed (non-redistributable) content on a publicly reachable registry. Demo such packs on `localhost` only.
- Uploads: enforce `MAX_UPLOAD_MB`; reject zip entries containing `..` or absolute paths; reject files not listed in the manifest; never execute uploaded content; serve SVG with `Content-Security-Policy: sandbox`.
- Rate limits: tutor-gateway per `classCode` and per IP; studio-api `/v1/events` per IP.
- No cookies. No third-party scripts, fonts or analytics anywhere.
- The Gemini key exists only in the environment of `pipeline` and `tutor-gateway`.

## 8. Branding

Display name and tagline come from `contracts/brand.json`. UIs import it at build time. Do not hard-code the product name in components, strings, file names or identifiers; use the repo slug `alp` for technical names.

## 9. Technology baseline (versions to pin; verify on day 1)

| Area | Choice |
|---|---|
| Python | 3.11+, FastAPI, Uvicorn, Pydantic v2, `google-genai` (official SDK; pin the exact version), `jsonschema`, `PyMuPDF`, `pytesseract` (optional), `ffmpeg` on PATH, `pytest`, `ruff` |
| Web | TypeScript strict, Vite, React, `vite-plugin-pwa` (Workbox), `dexie`, `minisearch`, `markmap-lib` and `markmap-view` (MIT), `vitest`, `@playwright/test`, `@axe-core/playwright`, `openapi-typescript` for types |
| Contracts | JSON Schema 2020-12, OpenAPI 3.1, RFC 9457 problems |
| Dev tools | `make`, Node 20+ |



---

<!-- Ref 03 -->

# Ref 03. Contracts and versioning (shared reference)

**The contract is the product's spine.** Everything a service says to another service is defined once, in `contracts/`, and checked by tools. Practices behind this, from research on multi-agent builds: write the machine-readable spec first, let every side generate types and mocks from it, and make a build fail when an implementation drifts.

## 1. What is in `contracts/`

| Path | What | Who reads it |
|---|---|---|
| `schemas/common.schema.json` | ids, language codes, reading levels, timestamps, the `Problem` error body | everyone |
| `schemas/manifest`, `content`, `glossary`, `study`, `mindmap`, `qa`, `audio`, `embeddings` `.schema.json` | the files inside a chapter pack | pipeline writes; registry validates; learner reads; tutor-gateway reads `content` and `embeddings` |
| `schemas/draft.schema.json` | a chapter before publishing (embeds the pack file shapes plus review flags) | pipeline writes; studio edits; pipeline reads back |
| `schemas/event.schema.json` | learner events | learner writes; studio-api validates |
| `schemas/class-index.schema.json` | what a class code resolves to | registry writes; learner reads |
| `schemas/tutor.schema.json` | tutor request and response | learner calls; tutor-gateway serves |
| `openapi/pipeline.yaml`, `studio-api.yaml`, `registry.yaml`, `tutor-gateway.yaml` | every HTTP endpoint | provider implements; consumers generate clients and mocks |
| `fixtures/` | golden packs v1 and v2, a deliberately tampered pack (`invalid-hash-mismatch.zip`), example class index, events, tutor messages, a sample chapter PDF | everyone, for tests |
| `brand.json` | display name and tagline | UIs |

Machine checks: `python3 tools/validate_contracts.py` (the contracts are valid), `python3 tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict (and the same for golden-pack-v2)` (the golden packs are valid), `python tools/validate_pack.py <dir|zip> [--strict]` (any pack is valid).

## 2. How each AI uses the contract

1. **Generate types, never hand-write them.**
   - TypeScript: `npx openapi-typescript contracts/openapi/<file>.yaml -o src/api/<file>.d.ts` (the tool supports OpenAPI 3.0 and 3.1). Generate into a git-ignored folder in your service; run it in your `postinstall`.
   - Python: write Pydantic models that mirror the schemas, with a camelCase alias generator, then **prove** equality by validating real responses against the JSON Schema in tests (`tools/alp_schemas.py` gives you `errors_for(schema_file, instance)`). Optionally generate with `datamodel-code-generator`.
2. **Validate at the edge.** Providers validate every request body against the contract; every service validates the files and responses it consumes in tests, and in production for anything crossing a trust boundary (uploads, events, packs).
3. **Test against the stubs and the fixtures first**, then against the real neighbour when integration starts.
4. **Never copy a schema into your code as a second source of truth.** Load the file from `contracts/schemas/` (or generate from it).

## 3. Mocks and stubs

- `tools/stubs.py` (stdlib only, tested) fakes registry (:8103), tutor-gateway (:8104) and the public half of studio-api (:8102) from the golden fixture, with failure hooks. Use it first.
- For endpoints the stubs do not cover (pipeline, the teacher half of studio-api), write a small test double inside your own tests from the OpenAPI file's request and response shapes. Do not add mock-server tools as dependencies.

## 4. Endpoint matrix (provider → consumers)

| Provider | Endpoint | Consumers |
|---|---|---|
| pipeline | `POST /v1/sources` | studio-api |
| pipeline | `POST /v1/jobs`, `GET /v1/jobs/{id}`, `POST /v1/jobs/{id}/cancel` | studio-api |
| pipeline | `GET /v1/drafts/{draftId}` | studio-api |
| pipeline | `GET /v1/jobs/{id}/artifact` | studio-api |
| pipeline | `GET /v1/health`, `GET /v1/quota` | studio-api (shows quota state in the UI) |
| studio-api | teacher routes under `/v1/classes/...` | studio-web |
| studio-api | `POST /v1/events`, `GET /v1/public/classes/{code}/replies` | learner-pwa |
| registry | `PUT /v1/classes/{code}`, `PUT /v1/classes/{code}/chapters/{id}`, `POST /v1/packs` | studio-api |
| registry | `GET /v1/classes/{code}`, `GET /packs/...` | learner-pwa, studio-web (preview), tutor-gateway (`content.json`) |
| registry | `GET /internal/packs/...` | tutor-gateway |
| tutor-gateway | `POST /v1/tutor/ask` | learner-pwa |

## 5. Authentication matrix

| Caller → provider | Credential |
|---|---|
| studio-web → studio-api (teacher routes) | `alp_studio_session` cookie from `POST /v1/auth/login` (writes send `X-Studio-Client: web`) |
| learner-pwa → studio-api `/v1/me/...` | `Authorization: Bearer <token>` from `POST /v1/auth/login` (student account) |
| learner-pwa → studio-api `/v1/events`, replies | none (scoped by `classCode`; rate limited) |
| studio-api → registry (writes) | `Authorization: Bearer $REGISTRY_ADMIN_TOKEN` |
| tutor-gateway → registry `/internal/...` | `X-Service-Token: $SERVICE_TOKEN` |
| learner-pwa → registry public, tutor-gateway | none |
| studio-api → pipeline | none in v1 (bind pipeline to localhost) |

## 6. Error catalogue

Every non-2xx body is `Problem` with `type`, `title`, `status`, and `code`. Clients switch on `code`.

| `code` | HTTP | When | Client behaviour |
|---|---|---|---|
| `validation_failed` | 400 or 422 | body or params violate the contract | show field errors (`errors[]`); do not retry |
| `not_found` | 404 | unknown class, chapter, version, job, file | show friendly message |
| `unauthorized` | 401 | missing or wrong token | studio-web returns to login |
| `forbidden` | 403 | token valid but action not allowed | show message |
| `conflict` | 409 | wrong state, stale `If-Match`, version not +1, same version different hash | reload and retry manually |
| `locked` | 423 | another editor holds the chapter lock | show who/when; read-only mode |
| `quota_exhausted` | 429 | rate limit or Gemini quota | wait `Retry-After`; learner falls back to offline tutor |
| `upstream_unavailable` | 502 or 503 | a dependency is down | retry later; learner falls back |
| `unsupported_media` | 415 | not a PDF / zip / expected type | show message |
| `payload_too_large` | 413 | over `MAX_UPLOAD_MB` or event body too big | show message |
| `hash_mismatch` | 422 | a pack file's sha256 or `contentHash` is wrong | pipeline bug; fail the job |
| `schema_mismatch` | 422 | a pack file fails its schema or integrity check | pipeline bug; fail the job |
| `internal_error` | 500 | bug | log with `requestId` |

## 7. Compatibility and change rules

- **Within `1.x` only additive changes**: new optional fields, new endpoints, new enum values clients may ignore. Removing, renaming, tightening or changing a type needs `schemaVersion` `2.0` and a new `/v2` path. In v1 of this project that does not happen.
- Consumers must **ignore unknown fields**; providers must **never rely on clients sending unknown fields**. (The schemas use `additionalProperties: false` to catch typos in *our own* output; consumers parse leniently.)
- **A change request is the only way to change a contract.** Write it in your service folder's `CHANGE-REQUESTS.md` (format in your brief's handoff part), keep building against the current contract; the human integrator decides, edits `contracts/` and tells every lane.
- Never "fix" the fixture to make your code pass. If the fixture is wrong, file a CR.

## 8. Things deliberately not in the contract (so nobody invents them)

No pagination, no websockets or server-sent events, no GraphQL, no multi-tenant auth, no server-side speech recognition endpoint, no endpoint that sends student data to an AI provider, no endpoint that lists all packs (learners discover chapters only through the classes they are members of).

Since contracts 2.0.0 (2026-12-11) students do have accounts: email and password, created by an admin or teacher, so a learner
sees exactly the classes they belong to (`GET /v1/me/classes`). Learner ids in events stay pseudonymous.



---

<!-- Ref 11 -->

# Ref 11. Dev environment, run order and CI

## 1. Prerequisites (CPU-only laptop, no paid services)

| Tool | Version | Used by |
|---|---|---|
| Python | 3.11+ | all backends, `tools/` |
| Node | 20+ | studio-web, learner-pwa |
| `ffmpeg` | any recent | pipeline (WAV → Opus) |
| `make`, `git` | any | everyone |
| Gemini API key | free tier | optional; every service runs without it using `LLM_PROVIDER=fake` |

No GPU, Docker or database server is needed. Everything uses SQLite and files.

## 2. First commands

1. `python3 -m pip install -r tools/requirements.txt` (Python packages for the tools)
2. `python3 tools/validate_contracts.py` (schemas and OpenAPI files are valid)
3. `python3 tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict`, then the same for `golden-pack-v2` (golden packs pass)
4. In separate terminals: `python3 tools/stubs.py registry --pack-version 1` (:8103), `python3 tools/stubs.py tutor` (:8104), `python3 tools/stubs.py studio-public` (:8102)

If these pass, the contract layer is healthy and every lane can start.

## 3. Ports and start commands (each service README repeats its own)

| Service | Dev command | URL |
|---|---|---|
| pipeline | `uvicorn app.main:app --port 8101 --reload` | http://localhost:8101/v1/health |
| studio-api | `uvicorn app.main:app --port 8102 --reload` | http://localhost:8102/v1/health |
| registry | `uvicorn app.main:app --port 8103 --reload` | http://localhost:8103/v1/health |
| tutor-gateway | `uvicorn app.main:app --port 8104 --reload` | http://localhost:8104/v1/health |
| studio-web | `npm run dev -- --port 5102` | http://localhost:5102 |
| learner-pwa | `npm run dev -- --port 5105` (use `npm run build && npm run preview -- --port 5105` to test the service worker) | http://localhost:5105 |

The service worker is **not** active in `vite dev` unless configured; test PWA and offline behaviour against the production preview build.

## 4. Environment files

Each service ships `.env.example` containing only the variables from the table in Ref 02 that it uses, with dev defaults. Never commit `.env`. `LLM_PROVIDER=fake` is the default so a clean checkout starts without secrets. The Gemini key is read only from the environment of the pipeline and tutor-gateway processes.

## 5. Mocks and types

Use `tools/stubs.py` for registry, tutor and studio public routes; write small test doubles for anything else.

Type generation for web clients: `npx openapi-typescript contracts/openapi/<file>.yaml -o src/api/<name>.d.ts`. Python services should validate their own responses against the OpenAPI examples in tests rather than generate models (generation tools vary; the tests are what matter).

## 6. Integration run (after all four lanes are done)

Start in this order: registry, tutor-gateway, pipeline, studio-api, studio-web, learner-pwa. Then follow Ref 12 section 5 (E2E scenario). No start-all script is provided; start each service in its own terminal.

## 7. Git workflow (kit is a monorepo)

- One branch per AI: `ai-1-pipeline`, `ai-2-studio`, `ai-3-platform`, `ai-4-learner`. Each branch touches **only** its lane folder (AI-3 also `.github/workflows/ci.yml`). A diff touching anything else is rejected at review.
- Integrator merges in order: platform, pipeline, studio, learner, resolving nothing by editing others' code (a conflict means a boundary was crossed: open a change request).
- Conventional commit prefixes: `pipeline:`, `studio:`, `platform:`, `learner:`, `contracts:`.

## 8. CI

`.github/workflows/ci.yml` is owned by AI-3. Required jobs and commands are listed in Ref 08 section 7. Rules:

- CI must be green on every branch before the integrator merges.
- Contract validation runs on every PR, even ones that do not touch `contracts/`.
- A PR that changes `contracts/` must also bump `contracts/CHANGELOG.md` and be approved by the integrator (see Ref 13).
- No secrets in CI. All tests use the fake provider and stubs.

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| `ModuleNotFoundError: jsonschema` | `python3 -m pip install -r tools/requirements.txt` |
| CORS error in the browser | add the origin to `CORS_ORIGINS` of the called service |
| Learner app does not work offline | you ran `vite dev`; use build + preview |
| `hash_mismatch` on upload | you edited a pack file after building it; rebuild via the pipeline, never by hand |
| Gemini 429 | expected on free tier; the pipeline pauses with `paused_quota`; set `LLM_PROVIDER=fake` to continue developing |
| Hindi text looks broken | missing Devanagari font or text not NFC-normalised |



---

<!-- Ref 12 -->

# Ref 12. Testing and evaluation

## 1. Principles

1. **The golden fixture is the truth.** If your output differs from `contracts/fixtures/` in structure, you are wrong or the contract needs a change request.
2. **Test boundaries, not internals.** Every service must prove (a) it accepts what its consumers send and (b) it emits what its consumers expect. Both are checked against contract files.
3. **No network, no key in tests.** CI runs with `LLM_PROVIDER=fake`, stubs, and local files.
4. **Do not invent results.** Evaluation numbers come from real runs only; the report generator prints sample sizes.

## 2. Test layers

| Layer | Owner | What | Tool |
|---|---|---|---|
| L0 Contract validity | integrator/AI-3 | schemas and OpenAPI are valid; fixtures validate | `the contract and golden-pack checks (`python3 tools/validate_contracts.py`, then `python3 tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict` and the same for `golden-pack-v2`)` |
| L1 Unit | each lane | pure logic | pytest / vitest |
| L2 Contract (provider side) | each provider | every route's responses validate against the OpenAPI/JSON Schema; error bodies are `Problem` | pytest with `jsonschema` against `contracts/` |
| L3 Contract (consumer side) | each consumer | the client works against `tools/stubs.py` and against example payloads | pytest / Playwright |
| L4 Integration | integrator | two real services together | the integrator's `e2e.sh` |
| L5 E2E | integrator | the scenario in section 5 | Playwright + `curl` |
| L6 Accessibility | studio, learner | axe + keyboard | `@axe-core/playwright` |
| L7 Evaluation | AI-3 harness, run by humans | translation quality, comprehension, tutor grounding, accessibility tasks | `eval/` |

Optional, if time allows: Schemathesis can fuzz a running provider against its OpenAPI file (`schemathesis run contracts/openapi/registry.yaml --url http://localhost:8103`). It is **optional and was not run by the kit author**; run it if time allows and record findings in the integrator's notes.

## 3. Required test inventory per lane

Each lane doc lists its mandatory tests (Ref 06 §8, Ref 07 §7, Ref 08 §8, Ref 09 §7). The shared cross-lane tests are:

| ID | Test | Providers | Consumers |
|---|---|---|---|
| X1 | Golden v1 pack validates strict | pipeline output, registry upload | learner install |
| X2 | Pipeline built pack (fake provider, sample PDF) validates strict | pipeline | registry, learner |
| X3 | v1→v2 delta changes only `manifest.json` and `content.json` | pipeline/fixtures | learner |
| X4 | Tampered pack rejected with `hash_mismatch` | registry | studio shows error |
| X5 | Events replay idempotent (3 accepted, 3 duplicates) | studio-api | learner outbox |
| X6 | Out-of-chapter tutor question → `grounded=false`, no model call | tutor-gateway | learner UI |
| X7 | Quota exhaustion mid-job → `paused_quota` → resume continues without redoing finished stages | pipeline | studio UI |
| X8 | Registry class index ETag 304 | registry | learner |
| X9 | Problem bodies carry a known `code` | all | all |
| X10 | No learner id or question text in any log line | all | integrator greps logs |

## 4. Evaluation plan (humans, real data)

Purpose: turn the project's claims into numbers for the submission. Use `services/platform/eval/`.

| Question | Measure | Method | Honest caveat to print |
|---|---|---|---|
| Is our translation better than a plain machine translation? | chrF++ vs a human reference on about 50 sentences, plus native-speaker adequacy and fluency ratings (1 to 5) | system vs baseline (plain Gemini translate without glossary/verification) | n and one-teacher reference |
| Did the glossary help? | % of glossary terms rendered as locked | automated count | |
| Does the app help comprehension? | pre/post quiz score; 1-week retention | small pilot, with consent and no names, groups A (app) and B (textbook) | small, non-random pilot |
| Does the tutor stay in the chapter? | grounded accuracy, citation precision/recall, refusal correctness | `tutor_eval.py` over about 30 to 40 questions (at least a third out-of-chapter); report hallucination rate and out-of-scope refusal rate | question set written by team |
| Is it usable with assistive tech? | task completion and time | `a11y_tasks.csv` with one or more screen-reader users, with consent | few participants |
| Does it work offline? | automated Playwright offline scenario | CI | |
| Speech recognition | WER on about 20 recorded clips | `wer.py` if voice input is evaluated | accent mix |
| Is the mind map grounded? | share of nodes with a valid paragraph citation; teacher edit rate (nodes changed in review / nodes generated) | count from draft revision 1 vs approved draft | one chapter |

Never report an improvement without n. If n < 30 the report must say "small sample".

## 5. E2E scenario (the integration acceptance test)

Run with all services up and `LLM_PROVIDER=fake`. A script `e2e.sh` (on the integration branch) (written by the integrator, using `curl` and `jq`) and a Playwright spec cover the same steps.

1. `GET /v1/health` on 8101, 8102, 8103, 8104 → `ok`.
2. Studio: create class "Class 7 Science" language `hi` → receive a class code `C`. Registry `GET /v1/classes/C` returns it with no chapters.
3. Studio: create chapter `how-plants-make-food` (the golden chapter id, so the fake provider's golden text matches), upload `contracts/fixtures/sample-chapter.pdf` (regenerate with `python tools/make_sample_pdf.py`), generate draft. Poll until `draft_ready`.
4. Acquire lock, edit one `standard` sentence (with `If-Match`), save; revision increments.
5. Approve with `approvedBy: "Mrs. Lakshmi"`. Build. Poll until `built`.
6. Publish. Registry class index lists `how-plants-make-food` version 1; manifest and files fetchable; a role=server file is 404 publicly.
7. `python tools/validate_pack.py` on the downloaded pack → 0 errors.
8. Learner (Playwright): sign in as a student who is a member of `C`, install, go offline, read all three levels, answer a quiz question, ask a stored question (answer from `qa.json`), ask an out-of-chapter question offline (shows closest paragraphs and "save for later").
9. Turn on "Share progress with teacher", go online: events arrive in studio (insights shows one attempt, no learner id); "save for later" question is asked to the tutor and answered (fake) with citations.
10. Escalate a question with consent; teacher replies in studio; learner sees the reply after polling.
11. Teacher edits one sentence, approves, builds v2, publishes. Learner updates: network log shows exactly `manifest.json` and `content.json` downloaded.
12. Tamper test: upload a pack with one altered byte to the registry → 422 `hash_mismatch`; learner still on v2 unaffected.

Pass means all twelve steps succeed. Record results with timestamps in the integration checklist in the integrator guide.

Note: `sample-chapter.pdf` carries the golden pack's English source sentences only (no equations or figures), and the fake provider returns the golden Hindi for any source sentence that matches the golden text after whitespace normalisation (Ref 05 section 5). Pipeline extraction must therefore join wrapped lines inside a text block before splitting sentences. The built pack will not be byte-identical to the golden pack (it lacks equations and figures); it only has to pass `validate_pack.py --strict`.

## 6. Definition of done for the whole system

- L0 to L6 green in CI; E2E steps 1 to 12 pass.
- Every lane's acceptance checklist is ticked in its status file.
- No open **blocker** in `CHANGE-REQUESTS.md` in your service folder.
- Known limitations are listed honestly in the README (see Ref 00).



---

<!-- Ref 13 -->

# Ref 13. Sync protocol: how four AIs and one human stay in step

Research basis (see the final reply for sources): multi-agent builds fail mostly at the **seams**, where each agent's output is plausible alone but does not fit its neighbour. Counter-measures used here: one shared reference set, explicit file ownership, contract-first interfaces, golden fixtures, stubs, a single integrator, and written change requests instead of silent edits.

## 1. Roles

| Role | Who | Owns | May edit |
|---|---|---|---|
| Integrator | the human (you), optionally helped by a fifth AI with the integrator guide | `contracts/`, `tools/`, `reference-snippets/`, the briefs, merges | everything, but only via the process below |
| AI-1 pipeline | an AI | `services/pipeline/` (including its `HANDOFF.md` and `CHANGE-REQUESTS.md`) on branch `ai-1-pipeline` | its lane |
| AI-2 studio | an AI | `services/studio/` (including its `HANDOFF.md` and `CHANGE-REQUESTS.md`) on branch `ai-2-studio` | its lane |
| AI-3 platform | an AI | `services/platform/` (including its `HANDOFF.md` and `CHANGE-REQUESTS.md`) and `.github/workflows/ci.yml`, on branch `ai-3-platform` | its lane |
| AI-4 learner | an AI | `services/learner/` (including its `HANDOFF.md` and `CHANGE-REQUESTS.md`) on branch `ai-4-learner` | its lane |

Four AIs is the design: one per lane. Do not merge lanes.

## 2. The single source of truth

| Question | Authority |
|---|---|
| Shape of a file or message | `contracts/schemas/*.json`, `contracts/openapi/*.yaml` |
| Concrete valid example | `contracts/fixtures/` |
| Behaviour of a service | its lane spec file |
| Names, ports, env vars | Ref 02 |
| Accessibility and content rules | Ref 10 |
| Product intent | Ref 01 and the main plan |

Conflict order: **schema/OpenAPI → fixtures → Ref 02 → lane doc → everything else**. If two of these disagree, that is a kit bug: file a change request, do not choose silently.

## 3. Rules every AI follows (copied in each build brief)

1. Read-only: `contracts/`, `tools/`, `reference-snippets/` and the briefs.
2. Write only in your lane and your status file.
3. Use names exactly as written (fields, paths, env vars, ports, error codes).
4. Prove interoperability with the golden fixtures, `tools/validate_pack.py` and `tools/stubs.py`.
5. Never import another lane's code. Share data through HTTP and files only.
6. Do not ask the human mid-run; make the safest reasonable choice, record it in your status file under "Decisions", continue.
7. If blocked by the kit (contradiction, missing field), file a change request and continue with the most conservative interpretation that still passes the contract.

## 4. Change requests (CR)

Each AI appends an entry to `CHANGE-REQUESTS.md` in its own service folder (format in its brief). Never edit `contracts/` yourself.

Integrator workflow:
1. Triage daily: accept, reject, or defer, with a one-line reason.
2. If accepted: edit `contracts/` (schema/OpenAPI/fixtures), run `the contract and golden-pack checks (`python3 tools/validate_contracts.py`, then `python3 tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict` and the same for `golden-pack-v2`)`, regenerate fixtures if needed (`python3 tools/build_golden_fixture.py`).
3. **Additive and optional** changes: add a line to `contracts/CHANGELOG.md`, keep `schemaVersion` `1.x`. **Breaking** changes (rename, remove, tighten, new required field): bump the minor of the affected contract in the changelog, and notify every consumer lane in the CR block with a "Consumer action" note. Avoid breaking changes after the AIs have started.
4. Post the resolution in the CR block (`status: resolved`, commit/date) and, for anything that changes behaviour, note it in the integrator's decision log.
5. Tell the affected AI (paste the resolution into its session or its next prompt).

Because each AI works in one long pass, **freeze the contracts before kickoff**. Treat CRs raised mid-run as items for a second, short integration round.

## 5. Timeline

| Phase | What happens | Gate |
|---|---|---|
| 0 Freeze | integrator runs `the setup and checks (`python3 -m pip install -r tools/requirements.txt`, `python3 tools/validate_contracts.py`, `python3 tools/validate_pack.py` on both golden packs with `--strict`)`; fixes kit bugs; tags `contracts-v1.0` | all green |
| 1 Build | four AIs run in parallel on separate branches, each with its build brief | each writes its status file with every acceptance box ticked or explained |
| 2 Merge | merge platform → pipeline → studio → learner; CI | CI green |
| 3 Integrate | run E2E scenario (Ref 12 §5), fill `INTEGRATION-CHECKLIST.md` | all 12 steps pass |
| 4 Fix round | integrator hands each failing item to the owning AI as a short targeted prompt (include the failing command and output) | re-run E2E |
| 5 Evaluate | humans run `eval/` on a real chapter; teacher reviews Hindi | numbers recorded honestly |

## 6. What each AI hands back (handoff report)

Written to `HANDOFF.md` in the AI's service folder using the handoff template in its brief: how to run; test commands and results (paste real output); acceptance checklist; decisions made; deviations (with CR ids); known limitations; anything the integrator must verify manually.

The integrator rejects a handoff that lacks real test output.

## 7. Integration checks the integrator performs (not delegated)

- Diff review: each branch touched only its lane (`git diff --name-only main...branch`).
- Contract drift: grep each lane for field names not in the contracts (for example `grep -rn "learnerID"`), and for hard-coded ports or URLs.
- Run the shared tests X1 to X10 (Ref 12 §3).
- Secrets and privacy: `grep -rn "GEMINI_API_KEY" services/*/` must show only server-side files; no key in any `VITE_` variable; log grep for question text and `learnerId`.
- Dependency sanity: every added dependency has a licence you accept; no telemetry packages.

## 8. Using AI-model strengths (optional guidance)

Give the pipeline (hardest: PDFs, Gemini, state machine) to the strongest model you have. Studio and learner are the most UI-heavy; the learner has the most subtle requirements (offline, delta, accessibility), so give it a model with strong front-end skill and the longest context. The platform lane is the most mechanical. This is a suggestion; the kit does not depend on it.

## 9. Context hygiene for the AIs

Each AI should load only its own build brief and the shared folders (`contracts/`, `tools/`, `reference-snippets/`). It should **not** load other lanes' briefs. Keep the reference set small and stable; long generated files should not be pasted back into context.



---

<!-- Ref 15 -->

# Ref 15. UI direction: resemble Google NotebookLM (studio-web and learner-pwa)

The product's look and interaction model should **resemble Google's NotebookLM**: a calm, source-grounded workspace with three panels, numbered citations and a grid of generated study tools. Resemble the *pattern and feel*; do **not** copy Google's name, logo, icons, fonts or any other asset, and do not write "NotebookLM" or "Google" anywhere in the UI. Accessibility rules (Ref 10) always win over imitation.

## 1. What NotebookLM's layout is (public facts this direction is based on)

- Three panels: **Sources** (the material the work is based on), **Chat** (questions answered with citations), **Studio** (one-click generated outputs such as study guides, audio overviews and mind maps). Sources: Google's NotebookLM announcement and help pages.
- Chat answers carry **numbered citations**; each number points to the passage in a source that was used.
- The Studio panel is a **grid of tiles** (Audio Overview, Mind Map, Reports and similar); generated items appear as saved notes below the tiles; an audio player stays docked at the bottom while you browse other outputs.
- Mind maps are interactive: expand or collapse branches, zoom, and select a node to ask about it in chat.
- On phones the three panels become **three tabs**.

## 2. Mapping to this product

### learner-pwa (the main place this matters)

| NotebookLM idea | Our learner app |
|---|---|
| Sources panel | **Chapter** tab/panel: chapter list for the class, then the reader (three reading levels, glossary popovers, paragraph-level highlight). Each chapter is a card with title, version, size, "Update available" chip, offline-ready check. |
| Chat panel | **Ask** tab/panel: a summary card at the top (the chapter's `study.summary`), suggested-question chips (from `qa.json` and `followUps`), then the conversation. Answers show **numbered citation chips** `[1] [2]`; tapping one scrolls the reader to that paragraph and highlights it. Message footer: "Answered from this chapter" and, when `canEscalate`, a **Send to teacher** button. A "Guide me with hints" toggle maps to `mode`. |
| Studio panel | **Study** tab/panel: a 2-column grid of tiles: **Listen** (audio), **Voice-only mode**, **Mind map**, **Flashcards**, **Quiz**, **Key terms**, **Summary** (with comparison tables), **English help** (Language Ladder), and a "Coming soon" shelf with the three labelled Preview tiles (Audio dialogue, Subject atlas, Glossary Commons). Finished items appear in a "Saved" list below (quiz scores, saved words, saved answers). |
| Docked audio player | A mini player docked at the bottom of every screen while audio plays (play/pause, previous/next sentence, speed, close). Keyboard and screen-reader accessible. |
| Mind-map node → ask chat | Selecting a mind-map node offers "Ask about this" which opens Ask with the node label as the question (offline: opens search results from `qa.json` and paragraphs). |

Layouts: **≥ 1024 px** three columns (Chapter | Ask | Study); **768 to 1023 px** two columns (Chapter | Ask or Study, switchable); **< 768 px** one panel at a time with a bottom tab bar of three labelled tabs (Chapter, Ask, Study). Text labels on tabs (not icons only).

### studio-web (teacher)

| NotebookLM idea | Our studio |
|---|---|
| Sources panel | **Sources and structure** (left): the chapter's source PDF card with status chip, "Replace source", and an outline of paragraphs with flag counts; clicking an item jumps the center panel. |
| Chat panel | **Review canvas** (center): the side-by-side editor (English `source` left, editable `standard` or `simple` right), sentence flags inline, citation chips on generated study items. The center is where the teacher works; do not add a free-chat feature (there is no endpoint for it). |
| Studio panel | **Outputs** (right): tiles for **Glossary**, **Mind map**, **Study guide**, **Quiz**, **Flashcards**, **Q&A**, **Audio**, each with a status chip (generated, edited, needs review) opening its editor in the center; at the top the workflow buttons **Approve → Build → Publish** and a **Preview as student** tile. **Insights** and the **Questions inbox** are tiles on the class page. |

The class list and class page use the same visual language: cards on a soft grey page, a large class code with QR, chapter cards with status chips.

## 3. Visual language (tokens; define as CSS variables in your own service)

| Token | Light | Dark (follow `prefers-color-scheme`) |
|---|---|---|
| page background | `#F8FAFD` | `#131314` |
| panel / card surface | `#FFFFFF` | `#1E1F20` |
| subtle surface (tiles, chips) | `#F0F4F9` | `#282A2C` |
| text | `#1F1F1F` | `#E3E3E3` |
| secondary text | `#444746` | `#C4C7C5` |
| primary (links, focus, active tab) | `#0B57D0` | `#A8C7FA` |
| primary container (selected chip, citation chip) | `#D3E3FD` with text `#001D35` | `#0842A0` with text `#D3E3FD` |
| error | `#B3261E` | `#F2B8B5` |
| success | `#146C2E` | `#6DD58C` |
| warning surface | `#FFF4D6` with text `#7A4F01` | `#4A3A00` with text `#FFE08A` |

Contrast of the light pairs was calculated: text on white 16.5:1, secondary text on white 9.4:1, primary on white 6.4:1, primary on primary-container 4.9:1, error on white 6.5:1. Re-check any pair you add; never use a lighter grey for text than `#757775` (4.5:1 on white) and never for body text.

- **Shape:** 12 to 16 px radius on panels and cards, 999 px (pill) on chips and tabs, 8 px on inputs. Panels are white surfaces on the soft page background with a 1 px border (`#E3E3E3` light) rather than heavy shadows; one soft shadow is allowed for floating items (docked player, dialogs).
- **Type:** self-hosted open-licence fonts only: **Noto Sans** (Latin) and **Noto Sans Devanagari**, with `system-ui` fallback. Do not use Google Sans (not freely licensed) and load nothing from a font CDN. Base size 16 px (learner default 18 px), line-height 1.5 (1.7 for Devanagari body text), headings in the same family at weight 500 to 600.
- **Spacing:** 8 px grid; generous white space; max reading width about 70 characters in the reader.
- **Icons:** inline SVG from an Apache- or MIT-licensed set (for example Material Symbols or Lucide), embedded in your bundle; every icon button has a visible text label or an accessible name.
- **Citation chip:** small pill with the number, primary-container background, 44 px minimum touch target (use padding), focus ring 3 px primary, accessible name "Source 2: paragraph p003".
- **Tiles:** rounded rectangle, subtle surface, title, one-line description, status or progress chip, whole tile is one button.
- **Motion:** short fades and 150 to 200 ms transitions only; none when `prefers-reduced-motion`.
- **Empty and loading states:** friendly sentence plus one action; skeleton blocks for loading; never a bare spinner for more than 1 second without text.

## 4. Rules that outrank the look

1. Everything in Ref 10 (WCAG 2.2 AA, keyboard, focus, 44 px targets on the learner app, no colour-only state, reduced motion).
2. **Offline first:** no asset from the network at runtime; fonts, icons and images are bundled or in the pack.
3. **No third-party branding or trackers.** The product name comes only from `contracts/brand.json`.
4. Low-end phones: the three-panel desktop layout is for large screens; the phone layout is the primary design. Initial JS budget in the learner spec still applies.
5. The mind map's **accessible tree is primary**; the visual map is secondary.

## 5. UI acceptance checks (in addition to each lane's list)

- [ ] At 1280, 900 and 390 px widths the layouts described in section 2 appear (three columns, two columns, bottom tabs). Take a screenshot at each width with Playwright and keep them in a `screenshots/` folder inside your service folder.
- [ ] Light and dark themes both pass axe with zero serious or critical violations.
- [ ] Citation chips in an answer open and highlight the cited paragraph, by mouse, touch and keyboard.
- [ ] The docked audio player persists while moving between tabs.
- [ ] No request to any font, icon or CDN host (check the network log).



---

<!-- integration checklist -->

## Integration checklist (fill with real results)

Run after all lanes are merged and CI is green. Record date, commit hash and actual output for every line. A line is ticked only if you ran it.

## Setup
- [ ] `python3 tools/validate_contracts.py` and `python3 tools/validate_pack.py` (both golden packs, `--strict`) pass on the merged tree
- [ ] All six services start from their `.env.example` with `LLM_PROVIDER=fake`
- [ ] `GET /v1/health` on 8101, 8102, 8103, 8104 returns `ok`

## Shared tests (Ref 12 section 3)
- [ ] X1 golden v1 validates strict, accepted by registry, installable by learner
- [ ] X2 pipeline-built pack (fake provider, `python3 tools/make_sample_pdf.py`) validates strict
- [ ] X3 v1 to v2 delta downloads exactly `manifest.json` and `content.json`
- [ ] X4 tampered pack rejected with `hash_mismatch`
- [ ] X5 events replay: 3 accepted then 3 duplicates
- [ ] X6 out-of-chapter tutor question: `grounded=false`, zero model calls
- [ ] X7 quota pause and resume without redoing finished stages
- [ ] X8 class index ETag 304
- [ ] X9 every error body is a Problem with a known `code`
- [ ] X10 no learner id or question text in any log line (grep)

## E2E scenario (Ref 12 section 5)
- [ ] 1 health   - [ ] 2 create class   - [ ] 3 upload and draft   - [ ] 4 lock, edit, save
- [ ] 5 approve and build   - [ ] 6 publish, public file rules   - [ ] 7 validator on downloaded pack
- [ ] 8 learner install and offline use   - [ ] 9 events and queued question
- [ ] 10 escalate and teacher reply   - [ ] 11 v2 delta update   - [ ] 12 tamper test

## Accessibility
- [ ] Axe zero serious/critical on studio-web routes
- [ ] Axe zero serious/critical on learner routes
- [ ] Keyboard-only run, reader and quiz
- [ ] Screen reader smoke test (name the tool) or a written note that it was not done

## Security and privacy
- [ ] `grep -rn GEMINI_API_KEY services/` shows only server-side config
- [ ] No `VITE_` or `NEXT_PUBLIC_` variable holds a secret (there is no shared studio token any more)
- [ ] No third-party requests in the learner network log
- [ ] Studio insights contain no per-child data

## Real-world checks (not automatable)
- [ ] Real Gemini smoke test (Ref 05 section 6) on a short chapter; request counts recorded
- [ ] Native Hindi speaker reviewed UI strings and a chapter
- [ ] Teacher (Mrs. Lakshmi-type user) walked through the studio
- [ ] Learner device test on a low-end Android over throttled network


---

## Sample PDF for the end-to-end run

The contracts archive (`eLearn-shared-contracts.zip`) contains `tools/make_sample_pdf.py`; run `python3 tools/make_sample_pdf.py` to write `contracts/fixtures/sample-chapter.pdf` from the golden pack's English sentences.


---

## Second-round prompt (give to the owning AI for one failing item)

> Your service failed integration item <ID>. Command: <command>. Output: <paste>. Expected per <section of your brief>. Fix only inside your own service folder, re-run your own tests and the failing command, and update HANDOFF.md. Do not edit contracts or tools.
