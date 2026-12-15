# eLearn: offline-first learning for vernacular-medium students

A teacher uploads a textbook chapter. The pipeline translates and simplifies it into the learner's language, builds a mind map,
flashcards, quiz, glossary and per-sentence audio, and the teacher reviews it. The approved chapter is published as a versioned,
hash-checked **pack**. A learner signs in with an email address and password, installs the pack on a cheap phone and studies it offline: three reading
levels, audio read-along, mind map, quiz, and a tutor that answers only from the chapter.

Plan and product reasoning: [eLearn-Ecosystem-Plan.md](eLearn-Ecosystem-Plan.md). Integration rules: [AI-5_integrator_GUIDE.md](AI-5_integrator_GUIDE.md).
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
| `services/learner` | Vite + React PWA, IndexedDB, service worker | 5105 |
| `scripts/` | `setup.mjs`, `dev.mjs` (backend, frontend, start, stop, status), `doctor.mjs`, `e2e.py`, `backup.mjs`, `gemini_smoke.py` | |

## Run it (Windows, macOS or Linux)

Needs Python 3.11+, Node 20+ (22 recommended) and `ffmpeg` on PATH (Opus encoding).

```bash
node scripts/setup.mjs            # venv, dependencies, builds (a few minutes the first time; again after code changes)
```

Every day, in two terminals (each runs in the terminal you start it from; Ctrl+C stops it; fake LLM, no key needed):

```bash
node scripts/dev.mjs backend      # registry, tutor-gateway, pipeline (Python)
node scripts/dev.mjs frontend     # studio, learner
```

Open the teacher studio at <http://localhost:8102> and the learner app at <http://localhost:5105>. Sign in to the studio as
`admin@elearn.local` / `elearn-admin` (local mode only), then add teachers and students at <http://localhost:8102/admin>.
`node scripts/dev.mjs all` runs all five in one terminal. For scripts and CI there is a background mode:
`node scripts/dev.mjs start`, `status`, `logs <service>` and `stop` (logs in `.run/logs/`).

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
- Serve the studio over HTTPS and bind the pipeline to localhost. Packs are public by URL: never publish licensed text on a public registry.
- The registry stores packs per class (`class-packs/{classCode}/{chapterId}/{version}`), so different classes can use the same
  chapter id. Packs published before this layout stay readable under `/packs/...`. Clients follow `manifestUrl` from the class index.
- `npm run doctor` checks tools, disk, settings and every service (never prints a secret). `deploy/README.md` has the Caddy, systemd and
  Windows scheduler templates and the nightly backup. `GET /v1/metrics` on each service is for local monitoring only: do not publish it.
- `node scripts/backup.mjs` copies `data/` and keeps the newest 14 (stop the services first for a consistent copy). Set `DATABASE_URL` to use a real PostgreSQL
  server for the studio instead of the embedded one.
- Static hosting for learners: `services/platform/registry/scripts/export_static.py` exports the read-only registry routes.

## Honest status

Verified in this repository on Windows: contract and golden-pack validators; pipeline 66 tests, registry 32, tutor-gateway 65,
eval 7, studio 84, learner 55 unit and 27 Playwright (including axe light and dark); the 12-step scenario against the real services.
Phase 3 (accounts, review canvas, mind-map editor, Insights v2 with a privacy floor, class page) is described with its checks in
`REDESIGN-AND-FEATURES-PLAN.md` section 7.1.

**Not verified** (needs your key, devices or people): real Gemini calls (model ids, TTS voices and Hindi quality), Tesseract OCR and
local models, a native-speaker review of every Hindi string and the golden Hindi, Lighthouse, TalkBack or NVDA runs, low-end
Android devices, the GitHub Actions run, and the pilot study. See each service's `HANDOFF.md` for the lane's own notes.
