# HANDOFF: AI-2 teacher studio

## Identity
- Lane: AI-2. Service: studio-api + studio-web, built as one Next.js 16 app (API under `/v1`, web under `/`). Ports: the platform `PORT` (3000 in the sandbox) instead of 8102/5102 (see CR-5).
- Date (UTC): 2026-12-06 build session (sandbox clock). Branch name requested by the brief: `ai-2-studio`. Nothing was pushed to GitHub from this sandbox.

## How to run
```bash
cp services/studio/.env.example .env
npm install
npx drizzle-kit push
npm run build && npm run start
curl localhost:3000/v1/health        # {"status":"ok"}
```
Sign-in: email and password. Local first admin `admin@elearn.local` / `elearn-admin` unless `ADMIN_EMAIL` / `ADMIN_PASSWORD` are set
(2026-12-11: the shared `STUDIO_TOKEN`, passkeys and invite codes were removed; see `contracts/CHANGELOG.md` 2.0.0).

## How to test (real output)
```
$ python3 tools/validate_contracts.py
ok   schema audio.schema.json
ok   schema class-index.schema.json
ok   schema common.schema.json
ok   schema content.schema.json
ok   schema draft.schema.json
ok   schema embeddings.schema.json
ok   schema event.schema.json
ok   schema glossary.schema.json
ok   schema manifest.schema.json
ok   schema mindmap.schema.json
ok   schema qa.schema.json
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
$ python3 tools/validate_pack.py contracts/fixtures/invalid-hash-mismatch.zip (must fail)
ERROR size mismatch: content.json
ERROR hash mismatch: content.json
2 error(s), 0 warning(s)

$ npx vitest run
[dotenv@17.3.1] injecting env (1) from .env -- tip: 🛡️ auth for agents: https://vestauth.com

 RUN  v3.2.7 /app

 ✓ tests/api.test.ts (36 tests) 6467ms
   ✓ classes > returns 503 and stores nothing when the registry is down  1684ms
   ✓ teacher journey > pipeline down: upload and generate return 503 and keep the status  1680ms
   ✓ publish > pipeline artifact failure is 503 and nothing is stored  1670ms
 ✓ tests/web.test.ts (10 tests) 9ms

 Test Files  2 passed (2)
      Tests  46 passed (46)
   Start at  16:31:28
   Duration  7.63s (transform 278ms, setup 0ms, collect 795ms, tests 6.48s, environment 0ms, prepare 102ms)
```
Final validation sequence also run and passing: `npx next typegen`, `npm exec tsc -- --noEmit`, `npm run build`, `build_and_start` (success), `npx eslint src tests` (clean).

Live handshake against the real `tools/stubs.py studio-public` (class K7M2QX created first), same golden `events.example.json`, posted twice to both:
```
stub  : {"accepted": 3, "duplicates": 0, "rejected": []}
studio: {"accepted":3,"duplicates":0,"rejected":[]}
stub  : {"accepted": 0, "duplicates": 3, "rejected": []}
studio: {"accepted":0,"duplicates":3,"rejected":[]}
```

## Acceptance checklist
- [ ] Full teacher journey in Playwright against doubles. NOT DONE: no browser was available and Playwright is not installed. The same journey (create class, chapter, upload, draft, review edit, approve, build, publish, plus the failure paths) is covered at API level in `tests/api.test.ts` against pipeline and registry doubles written from the OpenAPI files.
- [x] `/v1/events` behaves like `tools/stubs.py studio-public` for the golden events (3 accepted, then 3 duplicates): tested in vitest and live against the real stub.
- [ ] Keyboard-only completion of the review workspace. NOT VERIFIED: built with native controls, labels, visible focus ring and a skip link, but no manual keyboard run was done.
- [ ] Ref 15 section 5 UI checks (layouts at 1280/900/390, axe light and dark, screenshots). NOT VERIFIED: the three/two/one panel layout and bottom tabs are implemented in CSS (`.ws`, `.ws-tabs`), light/dark tokens follow prefers-color-scheme, but no axe scan or screenshots were produced (no browser), so `screenshots/` does not exist.
- [x] No learner identifiers or question text in logs: tested (`keeps learner ids and question text out of the logs`).
- [x] README, `.env.example`, HANDOFF.md, CHANGE-REQUESTS.md exist in `services/studio/`.

## Decisions
- Stack: Next.js + Postgres/Drizzle (what the sandbox provides) instead of FastAPI + SQLite + Vite. Same paths, headers, codes and JSON shapes. Python tools (validators, stubs) were used for contract checks.
- Contracts are copied unchanged into `contracts/` (and `tools/`, `reference-snippets/`) in the app root so the server can load the schema files at runtime (`src/lib/schemas.ts` loads them with Ajv 2020; no schema is re-typed in code).
- Types are hand-written in `src/lib/types.ts` (openapi-typescript was not run).
- Mind-map preview is an accessible indented tree (role tree), not Markmap; the outline is the canonical form per Ref 10.
- Preview as student renders the latest draft text (approved text is what ships) in reader, screen-reader and low-bandwidth modes. It does not load the built zip or registry files.
- Approve and every save create a new draft revision (history kept in `studio_drafts`). Opening the review (taking the lock) moves draft_ready to in_review.
- After a failed job, retry uses a new idempotency key (nonce); regeneration needs `confirmRegenerate: true` once a draft exists.
- Save rule: edited standard/simple text returns to `draft` unless the same save changes that sentence's status to `verified` (a sentence that was already verified and is edited goes back to `draft`).
- Missing `If-Match` is 422; missing `X-Lock-Holder` is 423 (no valid lock).
- Registry 409 on publish: refresh `publishedVersion` from the class index, set the chapter back to `approved`, tell the teacher to rebuild.
- Events rate limit: 120 per minute per IP (env `EVENTS_RATE_PER_MIN`), in memory. Public routes answer CORS `*` (no cookies, no credentials).
- Class-wide locked terms for a new draft come from the latest draft of every other chapter in the class.

## Deviations and change requests
See CHANGE-REQUESTS.md (CR-1 to CR-5): Class schema cannot validate strictly; additive fields and routes; Next.js env names; stub accepts any class; stack deviation.

## Known limitations
- No Playwright journey, no axe scan, no screenshots, no keyboard or screen-reader run (see checklist).
- Not tested against the real pipeline or registry (neither exists yet); only against doubles and `tools/stubs.py`.
- Sign-in is by email and password (accounts, roles and the `/admin` console; see the 2026-12-11 note above). Lock leases are renewed every minute by an open tab; a crashed tab frees the lock after 10 minutes.
- Source replacement after a draft exists is not offered (use Regenerate draft, which uses the latest source). Only one source is used per draft (latest).
- Dictation uses the browser SpeechRecognition where available and was not exercised in a real browser.
- Hindi sample strings in the Commons preview are AI-written and unreviewed (Ref 10).
- Background polling runs inside the Next.js server process; it starts when the server starts (`instrumentation.ts`).

## Things the integrator must verify manually
- Real pipeline draft and build jobs end to end (polling, `paused_quota`, artifact download and registry upload with real hashes).
- Browser behaviour: keyboard run, 200% zoom, light/dark axe, layout at 1280/900/390 px, screenshots.
- Class QR opens the learner app at `<LEARNER_ORIGIN>`, where students sign in; teachers add students on the class Members page.

## Files created (top level)
- `src/app/v1/**` (API routes), `src/app/**/page.tsx` + `layout.tsx` + `globals.css` (web), `src/components/*`, `src/lib/**`, `src/i18n/en.json`, `src/db/schema.ts`, `src/instrumentation.ts`
- `tests/api.test.ts`, `tests/web.test.ts`, `tests/helpers.ts`, `vitest.config.ts`
- `contracts/`, `tools/`, `reference-snippets/` (unchanged copies of the shared folders)
- `services/studio/{README.md,HANDOFF.md,CHANGE-REQUESTS.md,.env.example}`
