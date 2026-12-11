# eLearn: offline-first learning for vernacular-medium students

A teacher uploads a textbook chapter. The pipeline translates and simplifies it into the learner's language, builds a mind map,
flashcards, quiz, glossary and per-sentence audio, and the teacher reviews it. The approved chapter is published as a versioned,
hash-checked **pack**. A learner joins with a class code, installs the pack on a cheap phone and studies it offline: three reading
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
| `scripts/` | `setup.mjs`, `dev.mjs` (backend, frontend, start, stop, status), `e2e.py`, `backup.mjs`, `gemini_smoke.py` | |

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

Open the teacher studio at <http://localhost:8102> (token `dev-studio-token`) and the learner app at <http://localhost:5105>.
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

1. Create a free key in Google AI Studio. Do not link billing. Keep it server-side only.
2. `GEMINI_API_KEY=... .venv/Scripts/python scripts/gemini_smoke.py` checks the model ids, structured output, 768-dim embeddings and TTS.
3. Put the key in `services/pipeline/.env` and `services/platform/tutor-gateway/.env` with `LLM_PROVIDER=gemini`, then restart.
   Model ids are env vars (`GEMINI_MODEL_BULK`, `_HARD`, `_TTS`, `_EMBED`, `_TUTOR`); copy the exact ids from AI Studio.

The pipeline caches every LLM answer per job, keeps finished audio clips by content hash (a rebuild spends no TTS quota and a
learner's update downloads only the sentences you changed), pauses on quota (`paused_quota`) and resumes by itself.

## Production notes

- Teacher sign-in. Locally the studio accepts the shared bearer token (`STUDIO_TOKEN`). For a school, set `STUDIO_MODE=production`
  and `STUDIO_ORIGIN` (the https address teachers open; passkeys are tied to it). The shared token then stops working and teachers
  use accounts: passkeys first, an optional passphrase of 15 or more characters, and one-time invite codes. On first start with no
  accounts the studio writes a first admin invite to `DATA_DIR/first-admin-invite.txt` (it is never logged). Admins invite people
  and set roles under Settings, People; class teachers invite reviewers and teachers on the class Members page, which also shows the
  activity log (CSV download). Scripts use personal API tokens from Settings. Serve the studio over HTTPS and bind the pipeline to
  localhost. Failed sign-ins are throttled (10 a minute per address). Packs are public by URL: never publish licensed text on a public registry.
- The registry stores packs per class (`class-packs/{classCode}/{chapterId}/{version}`), so different classes can use the same
  chapter id. Packs published before this layout stay readable under `/packs/...`. Clients follow `manifestUrl` from the class index.
- `node scripts/backup.mjs` copies `data/` (stop the services first for a consistent copy). Set `DATABASE_URL` to use a real PostgreSQL
  server for the studio instead of the embedded one.
- Static hosting for learners: `services/platform/registry/scripts/export_static.py` exports the read-only registry routes.

## Honest status

Verified in this repository on Windows: contract and golden-pack validators; pipeline 66 tests, registry 32, tutor-gateway 65,
eval 7, studio 79, learner 55 unit and 25 Playwright (including axe light and dark); the 12-step scenario against the real services.
Phase 3 (accounts, review canvas, mind-map editor, Insights v2 with a privacy floor, class page) is described with its checks in
`REDESIGN-AND-FEATURES-PLAN.md` section 7.1.

**Not verified** (needs your key, devices or people): real Gemini calls (model ids, TTS voices and Hindi quality), Tesseract OCR and
local models, a native-speaker review of every Hindi string and the golden Hindi, Lighthouse, TalkBack or NVDA runs, low-end
Android devices, the GitHub Actions run, and the pilot study. See each service's `HANDOFF.md` for the lane's own notes.
