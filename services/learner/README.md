# Learner PWA (AI-4, port 5105)

Offline-first learner app: a student signs in with the email address and password their teacher or school admin gave them
(a temporary password must be replaced at first sign-in; "Forgot your password?" emails a reset link), gets their classes from
the studio, installs a chapter pack (delta updates, hash-verified), then reads at three levels (by page, in English or the class
language), listens, studies (mind map, flashcards, quiz, key terms, summary), asks the tutor or the teacher, and sees Progress (worked
out from what is stored on the device). After sign-in, downloaded chapters work offline. Settings also has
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
python3 tools/stubs.py registry [--pack-version 1|2|3|4]   # 8103 (3 has book pages, 4 also English)
python3 tools/stubs.py tutor                            # 8104
python3 tools/stubs.py studio-public                    # 8102
```
Dev server: `npm run dev`.

## Android app (Capacitor)
The same build, packed into an APK in `android/`. Needs Node 22, JDK 21 and the Android SDK (`ANDROID_HOME`, or `sdk.dir` in `android/local.properties`).
```bash
npm run build && npx cap sync android          # VITE_* URLs must be https:// addresses for a real build (see deploy/README.md)
cd android && ./gradlew assembleDebug          # android/app/build/outputs/apk/debug/app-debug.apk
```
To try it against studio/registry/tutor-gateway running on this computer over plain http, use the emulator's host address
(`VITE_*_URL=http://10.0.2.2:<port>`) and run `CAP_DEV=1 npx cap sync android` (this only allows http for that test build). The app's
origin is `https://localhost`: add it to `CORS_ORIGINS` of the studio, registry and tutor-gateway.

**Fingerprint sign-in** (Android app only; the browser and the PWA never show it). After the first password sign-in the app offers
to use the fingerprint the person already uses to unlock the phone; Settings > Account has the switch. The session token (not the
password) is then kept in the Android Keystore behind that fingerprint (`src/lib/biometric.ts`, plugin
`@capgo/capacitor-native-biometric`) and the copy in IndexedDB is blanked. The app locks on start and after 2 minutes in the
background; "Use email and password instead" always works. Turning it off, signing out or deleting the account removes the saved token.

## Voice bubble
The bubble, Voice home and the tutor by voice live in `src/voice/` (see `VOICE-LEARNING-PLAN.md`). A chapter can be opened there only when
its published pack has an audio lesson (`media/lesson.json`; the class index says `audioLesson`). Other chapters say "Coming soon".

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
- Lighthouse was NOT run in this environment.
