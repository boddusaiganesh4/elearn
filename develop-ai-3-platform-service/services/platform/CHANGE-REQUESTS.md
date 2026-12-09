# Change requests (AI-3 platform)

No contract file was edited. Each entry below was worked around as described; the integrator decides.

## 1. registry.yaml documents too few responses for the admin writes
- Severity: normal
- Affects: `contracts/openapi/registry.yaml` (`PUT /v1/classes/{classCode}`, `PUT /v1/classes/{classCode}/chapters/{chapterId}`, `GET /packs/...`); lanes: studio (AI-2) and learner (AI-4).
- Problem: `PUT /v1/classes/{classCode}` lists only 200 and 401, but the brief requires validation of the body, so a bad body is 422 `validation_failed`. `PUT .../chapters/{chapterId}` lists 404 and 401, but the brief requires 422 when the pack language differs from the class language. `GET /packs/...` does not list 304 or 416 although ETag and Range are required.
- Proposal: add `'409'` and `'422'` (Problem) to `PUT /v1/classes/{classCode}`, `'422'` (Problem) to the chapters `PUT`, and `'304'` and `'416'` to `GET /packs/...` and `GET /internal/packs/...`. All additive.
- Workaround: the registry returns exactly these, all as `application/problem+json` (except 304, which has no body). My tests accept any 4xx/5xx that is a valid Problem.

## 2. Registry storage root: DATA_DIR or DATA_DIR/registry
- Severity: normal
- Affects: Ref 02 sections 5 and 6 (architecture); lane: platform and deployment.
- Problem: section 5 says the default `DATA_DIR` is `./data/<service>`, while section 6 titles the layout "Registry (DATA_DIR/registry)". Both cannot hold without a doubled `registry/registry` path.
- Proposal: say that `classes/` and `packs/` live directly inside `DATA_DIR`.
- Workaround: `classes/` and `packs/` are written directly in `DATA_DIR` (default `./data/registry`).

## 3. Ref 05 requires a disk cache of model output; Ref 02 and the privacy rules say the gateway keeps in-memory caches only
- Severity: normal
- Affects: Ref 05 section 2 ("Disk cache", mandatory) versus Ref 02 section 1 (tutor-gateway data store: in-memory caches) and Ref 05 section 8; lane: platform.
- Problem: a disk cache keyed by the prompt would write learners' question text to disk, which the gateway otherwise never does (it logs only a hash).
- Proposal: state that the disk cache is for the pipeline only and that the gateway's 24 h answer cache is in memory.
- Workaround: the gateway has no disk cache. Answers are cached in memory for 24 hours, keyed by chapter, version, normalised question, mode and level.

## 4. Ref 05 "sleep and retry on 429" conflicts with the 20 s learner timeout
- Severity: normal
- Affects: Ref 05 section 2 (429 handling) versus Ref 02 section 4 (learner to tutor timeout 20 s); lane: platform.
- Problem: sleeping 20 s on a per-minute 429 inside a live question would exceed the learner's 20 s timeout, so the learner would see a timeout instead of the documented 429 with `Retry-After`.
- Proposal: say that the interactive tutor does not sleep on 429 and returns it at once, while the pipeline sleeps and retries.
- Workaround: the gateway adapter raises `QuotaExhausted` on the first 429 (retry time: next Pacific midnight if the message says "per day", else 60 s) and the API returns 429 with `Retry-After`. 5xx and network errors are retried with backoff 0.5 s, 1 s, 2 s plus jitter, within a 15 s deadline.

## 5. "3 tries, backoff 0.5 s, 1 s, 2 s" lists three delays for three tries
- Severity: normal
- Affects: Ref 02 section 4 (timeouts and retries); lane: platform (registry client in the gateway).
- Problem: three tries have two gaps, not three.
- Proposal: say "up to 4 tries" or "3 tries with delays 0.5 s and 1 s".
- Workaround: the gateway's registry client makes 3 tries with delays 0.5 s and 1 s (plus jitter); the Gemini adapter makes up to 4 tries with the three delays.

## 6. Tutor-gateway OpenAPI does not document 413
- Severity: normal
- Affects: `contracts/openapi/tutor-gateway.yaml`; lane: learner (AI-4).
- Problem: a request body above 64 KiB is rejected with 413 `payload_too_large` (a guard against abuse; a valid `AskRequest` is far smaller), but `POST /v1/tutor/ask` lists only 200, 404, 422, 429, 503.
- Proposal: add `'413'` (Problem) to `POST /v1/tutor/ask`.
- Workaround: the gateway returns 413 as a Problem.
