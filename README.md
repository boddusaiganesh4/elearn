# eLearn: offline-first learning for vernacular-medium students

A teacher uploads a textbook chapter. The pipeline translates and simplifies it into the learner's language, builds a mind map,
flashcards, quiz, glossary and per-sentence audio, and the teacher reviews it. The approved chapter is published as a versioned,
hash-checked **pack**. A learner signs in with an email address and password, installs the pack on a cheap phone and studies it offline: three reading
levels, audio read-along, mind map, quiz, and a tutor that answers only from the chapter. The learner app is also packaged as a
**Capacitor 8 Android app** (`services/learner/android`) with optional fingerprint sign-in.

Also in the studio: a viewer for the uploaded PDF, an English switch in the preview so a teacher can check a chapter drafted in a
language they read less well, a printable handout of the published chapter with a QR code to it, **Glossary Commons**, redesigned
**Class insights**, and **delete chapter / delete class** controls (which also remove layout v2 packs from the registry).

Plan and product reasoning: [eLearn-Ecosystem-Plan.md](eLearn-Ecosystem-Plan.md). Android setup and status: [ANDROID-APP.md](ANDROID-APP.md).
**No Docker anywhere.** No database server either: the studio keeps its data in an embedded database inside `data/studio`.

## Layout

| Folder | What | Port |
|---|---|---|
| `contracts/` | JSON Schemas, OpenAPI files, golden packs, brand. The single source of truth. Changes are logged in `contracts/CHANGELOG.md`. | |
| `tools/` | Pack and contract validators, stub servers, sample builders | |
| `services/pipeline` | Python, FastAPI: PDF to draft, approved draft to pack (Gemini, local models or a fake provider) | 8101 |
| `services/studio` | Teacher app: the studio API (`/v1/...`) and the teacher web UI in one Next.js process | 8102 |
| `services/platform/registry` | Python, FastAPI: validates and serves packs and class indexes | 8103 |
| `services/platform/tutor-gateway` | Python, FastAPI: grounded tutor answers, holds the Gemini key | 8104 |
| `services/platform/eval` | chrF++, WER, tutor grounding and report scripts | |
| `services/learner` | Vite + React PWA (IndexedDB, service worker) + Capacitor 8 Android app (`android/`) | 5105 |
| `design/` | Design tokens and window size classes shared by the studio and the learner app | |
| `scripts/` | `setup.mjs`, `dev.mjs` (backend, frontend, start, stop, status), `doctor.mjs`, `backup.mjs`, `e2e.py`, `gemini_models.py`, `gemini_smoke.py` | |
| `deploy/` | Templates for running it on a server: Caddy (HTTPS), systemd units, a Windows Task Scheduler script | |

## Run it (Windows, macOS or Linux)

Needs Python 3.11+, Node 20+ (22 recommended) and `ffmpeg` on PATH (Opus encoding).

```bash
node scripts/setup.mjs            # venv, dependencies, builds (a few minutes the first time; again after code changes)
```

Every day, one command (no key needed, a fake LLM is used until you add one):

```bash
npm start                         # all five services in the background; logs in .run/logs/
npm run status                    # what is up
npm stop                          # stop what npm start started
npm run doctor                    # check tools, disk, settings and every service
```

To see the output as it happens, use two terminals instead (Ctrl+C stops each):

```bash
node scripts/dev.mjs backend      # registry, tutor-gateway, pipeline (Python)
node scripts/dev.mjs frontend     # studio, learner
```

The studio and the learner app run from production builds. After changing their code, rebuild the one you changed
(`npm run build` in `services/studio` or `services/learner`), or you will keep seeing the old version.

Open the teacher studio at <http://localhost:8102> and the learner app at <http://localhost:5105>. Sign in to the studio as
`admin@elearn.local` / `elearn-admin` (local mode only), then add teachers and students at <http://localhost:8102/admin>.
`node scripts/dev.mjs all` runs all five in one terminal, and `node scripts/dev.mjs logs <service>` shows one service's log.

## Android app (Capacitor)

The learner app (`services/learner`) is packaged as a native Android APK with **Capacitor 8** (`app.elearn.learner`, Gradle 8.14,
compileSdk 36, minSdk 24) — no separate codebase. Needs Node 22, JDK 21, and the Android SDK (`ANDROID_HOME` or `sdk.dir` in
`services/learner/android/local.properties`).

```bash
cd services/learner
npm run build && npx cap sync android       # rebuild web assets and sync into android/
cd android && ./gradlew assembleDebug       # APK at app/build/outputs/apk/debug/app-debug.apk
```

- **Fingerprint sign-in** (Android app only; hidden in browser/PWA): stores the session token (never the password) in the Android
  Keystore via `@capgo/capacitor-native-biometric`, blanks the IndexedDB copy, locks on launch and after 2 minutes in the background,
  and always allows falling back to email and password.
- **UI & navigation:** Android-style nested Settings, studio-matched Home and sign-in screens, and hardware Back button handling
  via `@capacitor/app`.
- **Local testing:** use `CAP_DEV=1 npx cap sync android` for plain HTTP (`10.0.2.2` on the emulator, or `adb reverse` on a USB
  phone). Rebuild without `CAP_DEV=1` and with `https://` `VITE_*` URLs before sharing an APK. `https://localhost` is already
  in `scripts/dev.mjs` and `deploy/elearn.env.example` `CORS_ORIGINS`.

Full checklist, release steps, and known gaps: [ANDROID-APP.md](ANDROID-APP.md).

## Prove it works

```bash
.venv/Scripts/python scripts/e2e.py        # Windows;  .venv/bin/python scripts/e2e.py elsewhere
```

This drives the real services through the 12-step scenario of Ref 12 (class, upload, draft, edit, approve, build, publish,
install, tutor, events, reply, v2 delta update, tamper test). Per-service tests:

```bash
cd services/pipeline && ../../.venv/Scripts/python -m pytest -q          # also: services/platform/registry, tutor-gateway, eval
cd services/studio  && npx vitest run && npx tsc --noEmit
cd services/learner && npm test      # then stop the services and run: npx playwright test
python tools/validate_contracts.py && python tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict
```

## Using real Gemini

1. Create a free key in Google AI Studio. Do not link billing. Keys stay server-side.
2. Put them in `.env` at the repo root (gitignored), then find the models that answer for them:

   ```bash
   # .env
   LLM_PROVIDER=gemini
   GEMINI_API_KEYS=first-key,second-key
   ```
   ```bash
   .venv/Scripts/python scripts/gemini_models.py   # writes data/gemini-models.json, newest models first
   ```
3. Restart with `node scripts/dev.mjs stop` and `start`. For tests with the fake model, start with `LLM_PROVIDER=fake`.

When a model or key reaches a limit, the pipeline and the tutor move to the next one; a job pauses only when all of them are
used up. Embeddings always use one model (`GEMINI_MODEL_EMBED`), because vectors from two models cannot be compared, so only
the keys rotate there. Google counts limits per project, so two keys from one project share one limit. On the free tier Google
may use what you send to improve its products: do not send students' personal data.
Run the script again when a model is retired or a new one appears.

A draft also gets English versions of its study guide, quiz, flashcards, Q&A and glossary definitions for the studio's English
switch. That is two extra calls per draft; put `ENGLISH_STUDY=0` in `.env` to skip them. The English stays in the draft and is never
published to learners.

The pipeline caches every LLM answer per job, keeps finished audio clips by content hash (a rebuild spends no TTS quota and a
learner's update downloads only the sentences you changed), pauses on quota (`paused_quota`) and resumes by itself.

## Production notes

- Sign-in. Teachers, reviewers, admins and students all sign in with an email address and a password (studio at `/login`,
  learner app on its first screen). Locally the studio creates `admin@elearn.local` / `elearn-admin` on first start and prints it.
  For a school set, in `services/studio/.env`: `STUDIO_MODE=production`, `STUDIO_ORIGIN` (the https address of the studio),
  `LEARNER_ORIGIN`, and `ADMIN_EMAIL` + `ADMIN_PASSWORD` for the first admin (who must choose a new password at first sign-in).
  Admins manage people at `/admin` (add one, or import a CSV; each person gets a temporary password and must change it at first
  sign-in). Class teachers add students on the class's "Students and staff" page.
- Password rules follow NIST SP 800-63B: at least `PASSWORD_MIN_LENGTH` (8) characters, up to 128, any characters, common
  passwords refused, no forced complexity or expiry. Passwords are stored with scrypt; sessions are random tokens stored hashed
  (web: HttpOnly cookie, `STUDIO_SESSION_HOURS`, default 12; learner app: `APP_SESSION_DAYS`, default 30). Failed sign-ins are
  throttled (10 a minute per address). A password change or reset signs out other devices.
- "Forgot password" emails a single-use link (valid `PASSWORD_RESET_MINUTES`, default 30). To send it through Gmail: turn on
  2-Step Verification for the sending Google account, create an App Password at https://myaccount.google.com/apppasswords, and set
  `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=<the address>`, `SMTP_PASS=<the 16-letter app password>` and
  `MAIL_FROM` in `services/studio/.env` only (never commit it). Without SMTP, local mode prints the email in the studio's output;
  an admin can always give someone a temporary password instead.
- Anyone can delete their own account (studio Settings, or Settings in the learner app). Study activity is stored under a random
  device id, not the account, so what remains is anonymous. Teachers can download their class list first.
- Serve the studio over HTTPS and bind the pipeline to localhost. Packs are public by URL: never publish licensed text on a public registry.
- The registry stores packs per class (`class-packs/{classCode}/{chapterId}/{version}`), so different classes can use the same
  chapter id. Packs published before this layout stay readable under `/packs/...`. Clients follow `manifestUrl` from the class index.
- Teachers (or admins) can delete chapters and classes (`DELETE /v1/classes/{classCode}` and
  `DELETE /v1/classes/{classCode}/chapters/{chapterId}` on both studio and registry, contracts 2.14.0 / registry 1.2.0). Layout v2
  packs are removed from the registry; layout v1 packs and copies already downloaded on learner devices stay.
- For the Android app, keep `https://localhost` in `CORS_ORIGINS` on studio, registry and tutor-gateway. Keep keystores, APKs/AABs,
  `.env*` files, `.idea/` and local sample PDFs out of git (enforced by `.gitignore`).
- `npm run doctor` checks tools, disk, settings and every service (never prints a secret). `deploy/README.md` has the Caddy, systemd and
  Windows scheduler templates and the nightly backup. `GET /v1/metrics` on each service is for local monitoring only: do not publish it.
- `node scripts/backup.mjs` copies `data/` and keeps the newest 14 (stop the services first for a consistent copy). Set `DATABASE_URL` to use a real PostgreSQL
  server for the studio instead of the embedded one.
- Static hosting for learners: `services/platform/registry/scripts/export_static.py` exports the read-only registry routes.

## Honest status

Previously verified in this repository on Windows (before the Android and delete-endpoint changes): contract and golden-pack
validators; pipeline 86 tests, registry 40, tutor-gateway 68, eval 7, studio 125, learner 56 unit and 27 Playwright (including axe
light and dark); the 12-step scenario against the real services.
What has been built from the plan, and how each part was checked, is in `REDESIGN-AND-FEATURES-PLAN.md` section 7.1.

Added since then (details in [ANDROID-APP.md](ANDROID-APP.md) and [contracts/CHANGELOG.md](contracts/CHANGELOG.md)):
- **Android app** (manually verified on a Motorola Edge 70 Pro, Android 17 / API 37): password sign-in, class and chapter sync,
  chapter download and reading, fingerprint enable/lock/unlock, Android Back button, Settings, and updated sign-in UI.
- **Delete class / delete chapter** endpoints and studio UI (verified manually in a browser against the running stack; new tests
  were added in `services/platform/registry/tests/test_classes.py` and `services/studio/tests/api.test.ts`).
- **Fingerprint unit tests** added in `services/learner/src/tests/fingerprint.test.ts` (6 tests, mocked plugin; see `ANDROID-APP.md`).

**Not verified** (needs your key, devices or people): real Gemini calls as part of the test suite (model ids, TTS voices, Hindi
quality, the quality of the English versions), Tesseract OCR and local models, a native-speaker review of every Hindi string
(including the new `fp.*` strings) and the golden Hindi, Lighthouse, TalkBack or NVDA runs, low-end Android devices, the GitHub
Actions run, the `deploy/` templates on a real server, the full test suite after the latest Android/delete changes, and the
un-ticked Android items in `ANDROID-APP.md` (notably the offer dialog's "Use fingerprint" button, offline unlock, release signing,
push notifications, iOS, and in-app Google/Microsoft sign-in). See each service's `HANDOFF.md` for the lane's own notes.
