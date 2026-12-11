# HANDOFF: learner PWA (AI-4)

## Identity
Lane AI-4, service learner-pwa, port 5105 (preview/dev). Date (UTC): 2026-12-06.
Location: the host project root (`src/`, `e2e/`, `fixtures/`), not `services/learner/` and not on branch `ai-4-learner`, because the sandbox build is fixed to the project root (see Deviations). The files can be moved to `services/learner/` unchanged.

> **2026-12-11:** joining by class code was replaced by email and password sign-in (see `contracts/CHANGELOG.md` 2.0.0 and
> `README.md`). Test output below that mentions "join" is from the original build.

## How to run
```
npm install
cp .env.example .env
npm run build
npx vite preview --port 5105 --strictPort
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:5105/    # 200
```
Stubs: `python3 tools/stubs.py registry|tutor|studio-public` from the shared repo (needs `pip install -r tools/requirements.txt`).

## How to test
Shared checkers (run from the cloned shared repo):
```
python3 tools/validate_contracts.py   -> every line "ok"
validate_pack.py golden-pack-v1 --strict -> 0 error(s), 0 warning(s)
validate_pack.py golden-pack-v2 --strict -> 0 error(s), 0 warning(s)
validate_pack.py invalid-hash-mismatch.zip -> ERROR hash mismatch: content.json (2 error(s))
```
Unit tests (`npm test`), real output:
```
✓ src/tests/install.test.ts (13 tests) 238ms
 ✓ src/tests/outbox.test.ts (7 tests) 67ms
 ✓ src/tests/search.test.ts (7 tests) 8ms
 Test Files  3 passed (3)
      Tests  27 passed (27)
```
Playwright (`npx playwright test`, against tools/stubs.py, Chromium headless), real output:
```
✓   1 e2e/learner.spec.ts:54:1 › join, install, then read, listen, study, quiz and ask with the network blocked (1.9s)
  ✓   2 e2e/learner.spec.ts:94:1 › update v1 to v2 downloads exactly manifest.json and content.json (698ms)
  ✓   3 e2e/learner.spec.ts:109:1 › a tampered update fails and the old version stays usable (720ms)
  ✓   4 e2e/learner.spec.ts:121:1 › progress sharing is off by default and quiz answers create no upload (1.8s)
  ✓   5 e2e/learner.spec.ts:134:1 › outbox: offline quiz answers reach the stub once and replays are duplicates (1.5s)
  ✓   6 e2e/learner.spec.ts:158:1 › escalation sends nothing before consent, then sends the question (766ms)
  ✓   7 e2e/learner.spec.ts:178:3 › tutor 429 shows a friendly message (565ms)
  ✓   8 e2e/learner.spec.ts:178:3 › tutor 503 shows a friendly message (524ms)
  ✓   9 e2e/learner.spec.ts:189:1 › offline question without a stored answer shows chapter parts and can be saved (561ms)
  ✓  10 e2e/learner.spec.ts:201:1 › export, delete, import verifies; a tampered file is rejected (721ms)
  ✓  11 e2e/learner.spec.ts:218:1 › preview screens make no network requests (2.9s)
  ✓  12 e2e/learner.spec.ts:233:1 › voice-only mode and English help ladder (1.1s)
  ✓  13 e2e/learner.spec.ts:248:1 › mind map tree keyboard behaviour (844ms)
  ✓  14 e2e/learner.spec.ts:266:1 › equation has a spoken accessible name (453ms)
  ✓  15 e2e/learner.spec.ts:273:1 › layouts at 1280, 900 and 390 px, with screenshots (719ms)
  ✓  16 e2e/learner.spec.ts:299:3 › axe: zero serious or critical violations on every route (light) (9.5s)
  ✓  17 e2e/learner.spec.ts:299:3 › axe: zero serious or critical violations on every route (dark) (9.8s)
  ✓  18 e2e/learner.spec.ts:335:1 › brand name comes from brand.json (163ms)
  18 passed (38.2s)
```
Final re-run after the last UI change: `18 passed (37.1s)`.
Build: `dist/index.html 474 kB, gzip ~146 kB` (all JS, CSS and strings inline; under the 200 KB initial budget).
Screenshots at 1280, 900, 390 px and with the docked player are in `screenshots/`.

## Acceptance checklist
- [x] Playwright scenarios pass against tools/stubs.py with the golden fixtures; the first test goes offline after install (context.setOffline) and reads, changes level, opens glossary, starts audio, takes the quiz and asks the chlorophyll question.
- [x] No request leaves the app except registry, tutor-gateway, studio public and same-origin (asserted in test 1).
- [x] Voice-only mode, comparison tables, Language Ladder and three Preview screens exist. Voice-only, ladder and previews (zero requests) are covered by Playwright. Comparison tables are implemented but the golden pack has none, so they are NOT covered by a test.
- [x] No third-party scripts, fonts or analytics.
- [x] Ref 15 checks: layouts at 1280/900/390 (asserted), light and dark axe clean (zero serious/critical on join, share prompt, home, reader, glossary, 8 study views, ask, settings, privacy), citation chips highlight the paragraph (clicked, asserted), docked player persists across tabs (asserted at 390 px), screenshots saved.
- [x] Initial JS under 200 KB gzip (whole single file is ~146 KB); reading works offline.
- [ ] Lighthouse PWA/performance: NOT run. Reason: no Lighthouse/Chrome-with-UI available here. Also `sw.js` is only registered in production builds served over http(s); Playwright blocks service workers, so the SW itself is untested.
- [ ] Native-speaker review of Hindi strings, screen-reader smoke test (NVDA/TalkBack), 200% zoom and 4x text check: not done. Text size has 4 steps in Settings but no automated zoom test.
- [ ] Keyboard-only manual run: only the mind-map tree keys and dialog focus handling are automated; no full manual walkthrough was recorded.
- [ ] Share sheet on real phones with large files: not tested (headless Chromium has no share sheet; the file-download fallback was tested).

## Decisions
- Offline search index is built in memory when a chapter opens (not persisted at install); it is cheap and always matches the installed pack.
- A stored Q&A answer needs one shared content word and dice >= 0.6 with one stored phrasing. Otherwise the app goes online (if it can) or shows paragraphs.
- Core install skips `audio/*.opus` (optional download). If the old version had audio, an update also fetches changed audio.
- Export carries all client files present; import tolerates missing audio clips only. contentHash is recomputed from the manifest file list, which covers the server file entry without that file.
- Imported chapters not belonging to a joined class go to an "Imported" shelf with classCode `imported`; no events are created for them.
- Progress events are created only when sharing is on. `question_escalated` is queued only after the consent dialog.
- A "Send to teacher" button is also offered on offline/busy/resting fallbacks (the brief only mandates it when canEscalate); it still needs consent.
- Home is a full-width page; the three-panel workspace is the chapter screen.
- Settings has no separate "remember consent" switch: consent is always per question (safer than the brief's default-off toggle).
- Chosen app-update behaviour: the new SW waits, a banner offers Reload; it never reloads by itself.

## Deviations and change requests
- Built in the sandbox project root, with the fixed vite-plugin-singlefile build, instead of services/learner/ on branch ai-4-learner. Nothing was pushed to GitHub.
- No vite-plugin-pwa/Workbox, no openapi-typescript generation (types are hand-written in `src/lib/types.ts`, mirroring the schemas), no eslint (not installed). markmap-lib is not used: the outline is built from mindmap.json directly.
- `src/brand.json` and `fixtures/` are copies of the shared files (read-only originals untouched).
- Change requests: see CHANGE-REQUESTS.md (copied below).

# Change requests

1. severity: normal
   affects: build brief section 3 vs the build host (lane AI-4)
   problem: The brief asks for vite-plugin-pwa with Workbox injectManifest. The host project is fixed to vite-plugin-singlefile and `vite.config.ts` must not be edited, so a separately emitted service worker cannot be produced by the build.
   proposal: Allow a hand-written `public/sw.js` for the learner shell, or document single-file output as acceptable.
   workaround: hand-written `public/sw.js` (shell cache, waiting worker, "Reload" prompt). Pack files live in IndexedDB regardless.

2. severity: normal
   affects: reference Ref 09 section 5.1 (lane AI-4)
   problem: "Download audio" is optional after install, but class-index `clientBytes` includes audio and manifest has no flag separating core from audio.
   proposal: add optional `coreBytes` to class-index chapters.
   workaround: the app fetches the manifest (small) to show "X to read, plus Y for audio".


## Known limitations
- Hindi UI and pack text unreviewed. Fonts: no bundled Noto fonts, so Devanagari depends on the phone having one (the sandbox screenshots show boxes for that reason).
- Resume across app restarts is tested at the library level (staged files and Range partials in IndexedDB); the Playwright suite does not kill the network mid-install.
- Pending offline questions are asked automatically only when `navigator.connection` does not report cellular or saveData.
- Voice features rely on the browser's SpeechRecognition/speechSynthesis, which were not exercised in headless Chromium beyond the button states.
- Background sync is not used. Flush triggers: app open, online, tab visible, every 5 minutes, and after each action.
- The visual mind map is a simple layout and has not been tested with large maps.

## Things the integrator must verify manually
Real registry/tutor/studio-api (ETag handling, `/v1/events` response shape with `rejected`), real device install and offline start, service worker update flow, Lighthouse, TalkBack/NVDA runs, Hindi review, share sheet with a pack containing audio, speech voices on target phones.

## Files created
`index.html`, `src/` (App, main, api, db, sync, tutor, audio, components, routes, state, lib, i18n, styles, tests), `e2e/learner.spec.ts`, `playwright.config.ts`, `vitest.config.ts`, `fixtures/`, `public/` (sw.js, manifest.webmanifest, icons), `screenshots/`, `.env.example`, `README.md`, `CHANGE-REQUESTS.md`, `HANDOFF.md`.
