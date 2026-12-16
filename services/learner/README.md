# Learner PWA (AI-4, port 5105)

Offline-first learner app: a student signs in with the email address and password their teacher or school admin gave them
(a temporary password must be replaced at first sign-in; "Forgot your password?" emails a reset link), gets their classes from
the studio, installs a chapter pack (delta updates, hash-verified), then reads at three levels, listens, studies (mind map,
flashcards, quiz, key terms, summary) and asks. After sign-in, downloaded chapters work offline. Settings also has
"Delete my account", which removes the account on the studio and erases the app's data on the device. The stub student for local
tests is `asha@school.example` / `green leaves cook sunlight` (`tools/stubs.py studio-public`).
The display name comes only from `src/brand.json` (a copy of `contracts/brand.json`).

## Run
```bash
npm install
cp .env.example .env          # VITE_REGISTRY_URL, VITE_TUTOR_URL, VITE_EVENTS_URL (build-time)
npm run build                 # single-file dist/index.html (+ icons, manifest, sw.js)
npx vite preview --port 5105 --strictPort
# stand-ins for the other services (from the shared repo root):
python3 tools/stubs.py registry [--pack-version 1|2]   # 8103
python3 tools/stubs.py tutor                            # 8104
python3 tools/stubs.py studio-public                    # 8102
```
Dev server: `npm run dev`.

## Test
```bash
npm test                       # vitest unit tests (hash, delta planner, resume, outbox, search, export/import)
npm run build && npx playwright test   # e2e against tools/stubs.py; it starts the stubs itself, so stop the real services first
npm run typecheck
```
Playwright needs a Chromium (`npx playwright install chromium`) and its system libraries.

## Layout
`src/api` http + config; `src/db` Dexie database `alp`; `src/sync` install/delta/export/import, outbox, class index;
`src/tutor` MiniSearch offline search and answer flow; `src/audio` docked player; `src/components`, `src/routes` UI;
`src/i18n/{en,hi}.json` strings; `e2e/` Playwright; `fixtures/` copy of the golden packs for tests.

## Notes
- Hindi UI strings are AI-written drafts: `hi.json` has a `_reviewNeeded` header. Native review is required before real use.
- The sample Hindi pack text is also unreviewed (Ref 10).
- Fonts: system `Noto Sans` / `Noto Sans Devanagari` if present, else system-ui. No font is loaded from the network.
- Lighthouse was NOT run in this environment (see HANDOFF).
