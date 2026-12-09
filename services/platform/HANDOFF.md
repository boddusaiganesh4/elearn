# HANDOFF: AI-3 Platform (registry + tutor-gateway + eval + CI)

## Identity

- Lane: AI-3, platform. Services: registry (port 8103), tutor-gateway (port 8104), `eval/` scripts, `.github/workflows/ci.yml`.
- Date (UTC): 2026-12-06.
- Branch: `ai-3-platform`, committed locally in the working clone. **It is not pushed**: this environment has no GitHub credentials. Please push the branch, or copy `services/platform/` and `.github/workflows/ci.yml` into a checkout.
- Only `services/platform/` and `.github/workflows/ci.yml` were written. Nothing in `contracts/`, `tools/` or `reference-snippets/` was edited.

## How to run

Full copy-paste commands are in `services/platform/README.md`. Short version, from a clean checkout:

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r tools/requirements.txt -e "services/platform/registry[dev]" -e "services/platform/tutor-gateway[dev]" -r services/platform/eval/requirements.txt
(cd services/platform/registry      && cp .env.example .env && python -m app) &   # :8103
(cd services/platform/tutor-gateway && cp .env.example .env && python -m app) &   # :8104
curl localhost:8103/v1/health ; curl localhost:8104/v1/health
python services/platform/scripts/smoke.py        # full handshake against real processes (use other ports if 8103/8104 are busy)
```

I did start both services from their `.env.example` files, and both answered `/v1/health` (registry `{"status":"ok"}`, gateway `{"status":"ok","provider":"fake"}`).

## How to test

Run in a clean copy of the repository layout (no symlinks, no `ALP_REPO_ROOT`), and again in the working clone. Output below is pasted from the last run.

```
$ python3 tools/validate_contracts.py
ok   schema study.schema.json
ok   schema tutor.schema.json
ok   openapi pipeline.yaml
ok   openapi registry.yaml
ok   openapi studio-api.yaml
ok   openapi tutor-gateway.yaml

$ python3 tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict
0 error(s), 0 warning(s)
$ python3 tools/validate_pack.py contracts/fixtures/golden-pack-v2 --strict
0 error(s), 0 warning(s)

$ python3 tools/validate_pack.py contracts/fixtures/invalid-hash-mismatch.zip   (must fail)
ERROR size mismatch: content.json
ERROR hash mismatch: content.json
2 error(s), 0 warning(s)
exit code: 1

$ cd services/platform/registry && pytest && ruff check .
============================== 32 passed in 8.25s ==============================
All checks passed!

$ cd services/platform/tutor-gateway && pytest && ruff check .
============================== 65 passed in 1.25s ==============================
All checks passed!

$ cd services/platform/eval && pytest && ruff check .
============================== 7 passed in 1.34s ===============================
All checks passed!

$ python services/platform/scripts/smoke.py
ok   upload golden v1 -> 201
ok   upload golden v1 again -> 200
ok   upload golden v2 -> 201
ok   tampered zip -> 422 hash_mismatch
ok   no token -> 401
ok   create class
ok   assign v1
ok   class index has strong ETag and no-cache
ok   class index 304
ok   learner installs v1 (every client file verified)
ok   v1 -> v2 downloads exactly content.json
ok   Range: interrupted download resumes
ok   server file hidden on public route
ok   internal route needs the token
ok   tutor: chlorophyll question grounded, cites p003
ok   tutor: out-of-chapter question -> grounded=false, canEscalate
ok   tutor: guided_hints returns a hint
ok   tutor: bad request -> 422
ok   tutor: unknown class -> 404
ok   eval/tutor_eval.py on the template: accuracy 1.0, refusal 1.0

ALL CHECKS PASSED
```

Test coverage that matters for the handshake (all in these runs):

- Registry: golden v1 `201`, again `200`, v2 `201`, v1 with a different valid hash `409`, `invalid-hash-mismatch.zip` `422 hash_mismatch`, zip-slip variants (`../`, absolute path, `media/../../`, backslashes) and a symlink entry rejected, file not in the manifest rejected, oversize `413` (declared length and chunked), first version must be 1, public file headers, `Range` resume (including `If-Range`, suffix, `416`), `role: server` file `404` on the public route and `200` with a token on the internal route, ETag `304` for the class index and for files, language mismatch `422`, CORS, request-id echo, restart persistence. Every response is validated against `registry.yaml` and the schemas it references.
- Parity: `tests/test_stub_parity.py` starts `tools/stubs.py registry` and compares it with the real registry on 11 fixture requests (status, content type, bodies, error codes).
- Static export: `tests/test_static_export.py` exports, serves the folder with `python -m http.server`, and runs the learner's fetch sequence (class index, manifest, client files with hash checks), then the v1 to v2 delta (exactly `content.json`).
- Tutor: grounded Hindi answer for the chlorophyll question, English question against the Hindi chapter, out-of-chapter question gives `grounded=false` with zero provider calls (asserted: no generate and no embed call), invented paragraph id dropped, answer citing only invented ids refused, wrong-language answer refused, unknown markers reduced, truncation, rate limits per class and per IP (`429` with `Retry-After` and `retryAfterSeconds`), `FAKE_QUOTA_AFTER` gives `429` and cached answers still work, daily budget `429`, upstream error and timeout give `503`, cache hit costs no request, history skips the cache, `guided_hints` and `exam_revision` markers, 404 cases, version rules, registry down gives `503`, no question text in logs, request validation `422` and `413`, semantic retrieval with threshold and fallbacks, the Gemini adapter against a fake SDK client (429, daily 429, 5xx retries, network retry, repair once, budget, embed shape).
- Eval: scripts run on the templates and produce a report (n, small-sample line, FAKE banner).

## Acceptance checklist (Part 3, section 9)

- [x] Registry and gateway start from `.env.example` and pass their tests. (Started both from copied `.env.example` files; tests above.)
- [x] `tools/stubs.py` behaviour and the real registry are indistinguishable for the fixture requests (status codes, content types, bodies, error codes; the real registry may add the optional `changelog`). **Gateway: shapes only.** The tutor responses are validated against `AskResponse` and the fixture's `tutor.example.json` shape, but I did not run a side-by-side comparison with the tutor stub, whose answers are canned.
- [x] Learner-style access pattern works: class index, manifest, only changed files for v1 to v2 (tests and smoke run).
- [x] No Gemini key reachable from any browser path. Verified by code reading, not by a dedicated test: the key is read only in `tutor-gateway/app/config.py`, passed to the SDK client in `llm.py`, and returned by no route (health returns only the provider name). No question text in logs is tested (`test_no_question_text_in_logs`).
- [x] `export_static.py` produces a folder a static host can serve, and the install fetch sequence works against it (tested with `python -m http.server`).
- [x] The CI file runs the commands above. **Not run on GitHub**: I validated it as YAML and ran its commands locally, but no workflow run exists yet. The first push is the real test (see "Things the integrator must verify").
- [x] README and HANDOFF.md exist.

## Decisions

1. **Storage root.** `classes/` and `packs/` live directly in `DATA_DIR` (default `./data/registry`), not in `DATA_DIR/registry` (CR 2).
2. **Repository files at runtime.** The registry runs `tools/validate_pack.py` as a subprocess and the gateway loads `contracts/schemas/` from disk (no second copy of any schema). Both find the repository by walking up from the service folder, or use the optional `ALP_REPO_ROOT`. A deployment must ship `tools/` and `contracts/` next to the services.
3. **Upload rejections.** Not a zip or an empty body: `422 validation_failed`. Zip-slip, absolute path, backslash, symlink, duplicate entry: `422 schema_mismatch`. Unpacked size above `MAX_PACK_MB`: `413`. Validator problems: `hash_mismatch` if any message mentions a hash, size or contentHash problem, else `schema_mismatch`, with the validator's lines in `errors[]`. The version check (`409`) runs after validation, so an invalid pack is always `422`.
4. **Class language is fixed once a class has chapters.** `PUT /v1/classes/{code}` with another language then gives `409 conflict`, because the existing chapters would no longer match. Re-assigning an older version (rollback) is allowed. `changelog` falls back to the manifest's changelog when the request has none. `clientBytes` is the sum of `role: client` file sizes (the same figure the stub uses, 20936 for golden v1).
5. **Class index ETag** is the sha256 of the stored JSON bytes. **File ETag** is the manifest sha256 of the file (for `manifest.json`, the sha256 of its bytes). JSON files are gzipped when the client accepts it (never Opus, never Range responses); the ETag stays the file hash, with `Vary: Accept-Encoding`. Brotli is not offered.
6. **Internal route** serves `application/octet-stream` (as the contract and stub do) with `Cache-Control: private, no-store`.
7. **Malformed Range** is ignored (full `200`); an unsatisfiable range is `416` as a Problem with `code: validation_failed` (the code enum has no better value) and `Content-Range: bytes */size`. Multi-range requests are answered with the full file.
8. **Retrieval.** Fake provider: lexical retrieval only, and no embedding call is made, which is why an out-of-chapter question costs zero model calls. Gemini provider: query embedding, cosine top 4, `MIN_SIMILARITY`; if the stored embeddings use another model or dimension than `GEMINI_MODEL_EMBED` or 768, or the embedding call fails, lexical retrieval is used and a warning is logged. A semantic search that finds nothing above the threshold is final (not grounded); the lexical rescue is not applied, because common words would cause false grounding.
9. **Lexical retrieval.** Unicode-aware tokens (combining marks and ZWJ/ZWNJ stay inside words), small English and Hindi stop lists, English plural stripping, first 6 characters of long Indic words (inflection), idf-weighted coverage of the question's words, threshold `LEXICAL_MIN_COVERAGE = 0.5` (a constant in `retrieve.py`, not an env var). Searchable text per paragraph is source, standard and simple text, glossary term ids, equation spoken text, figure alt and description. **The 0.5 is not calibrated on a real chapter**; it is conservative (it refuses rather than guesses). Calibrate it with `eval/scripts/tutor_eval.py`.
10. **Prompt text** uses the standard-level paragraph text with `[[id|text]]` markers, plus spoken equation steps and figure alt and description for equation and figure paragraphs, so those paragraphs can be cited.
11. **Post-processing** beyond the brief's list: markers whose term id does not appear in the chapter text are reduced to their shown text; an answer whose letters are less than 50 % in the chapter language's script is replaced by the fixed refusal (logged); answers are cut at 1500 characters at a sentence end; at most 2 follow-ups of at most 200 characters.
12. **Caching.** 24 h in-memory answer cache keyed by chapter, version, normalised question, mode and level. Questions with `history` are not cached (their meaning depends on earlier turns). Retrieval refusals are not cached (free). No disk cache (CR 3).
13. **Quota.** `DailyBudget` counts every upstream request (generate, embed, retries), resets at midnight America/Los_Angeles. A 429 from Gemini is returned at once (CR 4). With the fake provider the budget also applies, so `DAILY_REQUEST_BUDGET` can be tested without a key.
14. **Fixed refusal message** exists for `hi` and `en`; other languages use English and log a warning (as the brief says).
15. **Rate limits** use the socket peer address as the client IP. Behind a proxy, run uvicorn with `--proxy-headers --forwarded-allow-ips` set to the proxy, or all users share one bucket.
16. **Request body cap** on the gateway: 64 KiB (`413`), CR 6.
17. **Day-1 smoke test (Ref 05 section 6): not done.** I have no Gemini key here. Model ids in `.env.example` are the brief's defaults, unverified.
18. **Pinned SDK:** `google-genai==3.7.0` (the version pip resolved today; the adapter uses `generate_content`, `embed_content`, `ThinkingConfig(thinking_level=...)`).
19. **Dependency versions** installed for these runs: fastapi 0.165.2, starlette 1.10.0, pydantic 2.14.4, httpx 0.29.0, numpy 2.4.6, jsonschema 4.26.0, pytest 9.2.0, ruff 0.17.6, sacrebleu 2.6.0, jiwer 4.0.0, pandas 3.1.2.
20. **`platform-smoke` and `eval` jobs** were added to CI beyond the brief's list (smoke runs the real processes). Lane jobs for other services only run when their folder has a `pyproject.toml` or `package-lock.json` (guessed paths: `services/pipeline`, `services/studio/api`, `services/studio/web`, `services/learner`).

## Deviations and change requests

No deviation from a contract. Six change requests were filed (none blocks anything); the file `services/platform/CHANGE-REQUESTS.md` has the full text:

1. `registry.yaml` documents too few responses for the admin writes, 304 and 416 (workaround: Problem bodies as described; additive fix proposed).
2. Registry storage root: `DATA_DIR` or `DATA_DIR/registry` (workaround: directly in `DATA_DIR`).
3. Ref 05's mandatory disk cache versus the gateway's in-memory-only rule and privacy (workaround: no disk cache).
4. Ref 05's "sleep and retry on 429" versus the learner's 20 s timeout (workaround: return 429 at once).
5. "3 tries, backoff 0.5 s, 1 s, 2 s" lists three delays for three tries (workaround: 3 tries with two delays in the registry client; 4 tries with three delays in the Gemini adapter).
6. `tutor-gateway.yaml` does not document 413 (workaround: Problem 413).

## Known limitations

- Real Gemini was never called: the adapter is tested only against a fake SDK client. Structured output, `thinking_level` on the chosen model, embedding model id and 768-dimension output are unverified.
- The lexical retrieval threshold is uncalibrated, and Hindi stemming is crude (first 6 characters). With the fake provider the tutor "answer" is the text of the best paragraph, not a generated reply.
- Only `hi` and `en` have a fixed refusal message. Script check covers the 11 target languages by Unicode block, but only Hindi was exercised.
- Registry: single process assumed for the in-memory manifest cache (locks work across processes, caches do not need invalidation because packs are immutable). No deletion endpoint, as specified. No brotli.
- Registry holds uploaded zips only briefly in `DATA_DIR/tmp`; a crash during upload leaves temp files until the next start (cleaned at start).
- Rate-limit buckets and caches are per process; with several workers the limits multiply.
- The tutor stub's `X-Stub-Fail` hook has no equivalent in the real gateway (tests use `FAKE_QUOTA_AFTER` instead).
- Accessibility: this lane renders no UI. The gateway supplies paragraph ids, `canEscalate` and `followUps` for the learner app's citation chips.

## Things the integrator must verify manually

1. Push `ai-3-platform` and watch the first GitHub Actions run (path filter syntax with YAML anchors in `dorny/paths-filter`, the guarded jobs for lanes that do not exist yet, `platform-smoke`).
2. With a real key: run the Ref 05 section 6 smoke test for the tutor (model id exists and is free, `thinking_level` accepted, embedding length 768 and norm 1, a 429 mapped to `QuotaExhausted` with the budget set to 1), then calibrate `MIN_SIMILARITY` and `LEXICAL_MIN_COVERAGE` on the real chapter with `eval/scripts/tutor_eval.py`.
3. Check the real pipeline's pack zip (not just the golden one) passes `POST /v1/packs` with `REGISTRY_STRICT=true`, including zip layout (files at the zip root, as the golden zips have).
4. Confirm studio-api's expectations of the registry: bearer token, `PUT` class with the exact body keys, and the extra `409` for a language change on a class that already has chapters.
5. Static host: export a real registry, deploy to the chosen host, and check its current per-file and per-site limits (the script warns at 25 MiB and 20,000 files, the brief's numbers) and that `_headers` is honoured.
6. Native review of the Hindi refusal text (it is the string from the brief); the Hindi fixture text itself was AI-written and is unreviewed.
7. Serve behind the real proxy and check the client IP the gateway sees (decision 15).

## Files created

```
.github/workflows/ci.yml
services/platform/README.md
services/platform/HANDOFF.md
services/platform/CHANGE-REQUESTS.md
services/platform/.gitignore
services/platform/scripts/smoke.py
services/platform/registry/        pyproject.toml, .env.example
    app/      main, config, storage, validate, errors, obs, auth, httputil, __main__
    app/routers/  health, classes, packs, files
    scripts/export_static.py
    tests/    conftest, openapi_check, test_packs, test_files, test_classes, test_static_export, test_stub_parity
services/platform/tutor-gateway/   pyproject.toml, .env.example
    app/      main, config, llm, retrieve, prompts, postprocess, limits, cache, registry, contract, ulid, errors, obs, __main__
    app/routers/  health, ask
    tests/    conftest, openapi_check, test_ask, test_retrieve, test_llm
services/platform/eval/            README.md, requirements.txt, pyproject.toml
    scripts/  chrf, wer, tutor_eval, report, common
    templates/  comprehension.csv, a11y_tasks.csv, tutor_questions.jsonl, translation_refs.jsonl   (all FAKE examples)
    tests/test_eval.py
```
