# Pipeline service (AI-1, port 8101)

Turns a source PDF (or scan, or pasted text) into a reviewed **draft**, and an approved draft into a **pack zip**.
Pauses on LLM quota limits and resumes by itself. Contract: `contracts/openapi/pipeline.yaml`.
Only studio-api calls this service. It calls no other service, only the LLM provider (Gemini, local, or fake).

## Run

Needs Python 3.11+, `ffmpeg` on PATH (Opus encoding; `ffprobe` is optional). The shared `contracts/` and `tools/`
folders must be above this folder (they are used at run time: schemas and `tools/validate_pack.py`).

```bash
python3 -m pip install -r tools/requirements.txt
cd services/pipeline
python3 -m pip install -e ".[dev]"        # add ,ocr for Tesseract OCR (pip install pytesseract Pillow + tesseract binary)
cp .env.example .env                      # defaults to LLM_PROVIDER=fake: no key needed
python3 -m uvicorn app.main:app --port 8101
curl localhost:8101/v1/health             # {"status":"ok","provider":"fake","version":"1.0.0"}
```

Typical flow (what studio-api does): `POST /v1/sources` -> `POST /v1/jobs {kind:"draft"}` -> poll `GET /v1/jobs/{id}`
-> `GET /v1/drafts/{draftId}` -> (teacher edits and approves) -> `POST /v1/jobs {kind:"build", version, draft, license}`
-> poll -> `GET /v1/jobs/{id}/artifact` (zip). Every non-2xx body is `application/problem+json`.

## Test

```bash
cd services/pipeline
python3 -m pytest tests -q        # all on LLM_PROVIDER=fake; about a minute and a half
ruff check .
```

Tests cover units (splitter, ids, NFC/ZWJ, numbers, markers, content hash), contract checks of every endpoint against
`pipeline.yaml`, the full PDF -> draft -> build -> `validate_pack.py --strict` run, quota pause/resume, idempotency, restart,
cancel, negative cases, the Gemini adapter against a stub client, and the local provider.

## Environment (see `.env.example`)

`PORT`, `DATA_DIR`, `LLM_PROVIDER` (`fake` default, `gemini`, `local`), `GEMINI_API_KEY` or `GEMINI_API_KEYS` (several, comma
separated), `GEMINI_MODELS_FILE`, `GEMINI_MODEL_BULK|HARD|TTS|EMBED`, `DAILY_REQUEST_BUDGET`, `MAX_UPLOAD_MB`, `ENGLISH_STUDY` (`1`
default; `0` skips the English versions of the study material), `FAKE_QUOTA_AFTER` (fake only), and for `local` only: `LOCAL_LLM_GGUF`,
`LOCAL_TRANSLATE_MODEL`, `LOCAL_EMBED_MODEL`. The provider is chosen by environment, never per request.

`GET /v1/metrics` returns request counts, timings, jobs by status and today's AI requests in Prometheus text. Keep it local.

## Data layout (under `DATA_DIR`)

`sources/{id}/original.*, meta.json` · `jobs/{id}/stage-*.json, llm-cache/, media/, pack/` · `drafts/{draftId}.json` and
`drafts/{draftId}.media/` · `artifacts/{jobId}.zip` · `jobs.sqlite3` · `llm-usage.json`.

## How it works (short)

- Draft job: extract (PyMuPDF; OCR for scanned pages; page images to the hard model for equations/figures) -> ids (permanent
  `p001`, `p001.s01`) -> translate (glossary first, then batches of 8 sentences; markers `[[termId|text]]` inserted in code)
  -> verify (numbers/units/formulae, equations, locked terms, back-translation) -> generate (study, mind map, Q&A, leak
  check) -> English versions of the study material, glossary definitions and Q&A (two calls, stored as the draft's optional
  `english`, matched by id, never put into a pack). Each stage checkpoints; the LLM disk cache means a resumed job asks nothing twice.
- The draft comes with the whole audio lesson (`write_whole_lesson`), written from the book's English, and with that
  lesson in the class language and in each chosen language. All of it waits for the teacher's approval. A part that
  cannot be written (quota, service away) is left empty for the teacher to make in the editor.
- Build job: audio (one Opus file per sentence per level, checkpoint per sentence) -> embeddings -> package (approved draft
  objects written unchanged, manifest, zip) -> `tools/validate_pack.py --strict` must pass before `succeeded`.
- A build is refused at `POST /v1/jobs` (422) unless the draft is approved, has a `version`, validates, and would produce a
  strict-valid pack (a dry run writes the pack without audio and runs the validator).

## Known limits

- Real Gemini calls, real TTS voices, Tesseract OCR and the local models were **not** exercised in this build (no key, no
  models, no Tesseract binary in the sandbox).
- Figure media travels only inside this service: a build for a draft that has figures needs the media saved when that
  draft was generated (same `draftId`). Otherwise the build is refused with 422.
- Equation detection is a heuristic (math symbols, few ordinary words); the hard model describes whatever it flags.
- v1 is built for English to Indic languages with Latin-script term matching and substring matching for Indic scripts.

## Prepared drafts (testing without AI)

`DATA_DIR/prepared/<name>/` may hold `prepared.json` (`sha256` of one PDF, `classCodes`, `targetLanguage`, `pages`,
`seconds`), `draft.json` and `media/`. When a listed class drafts exactly that file, the pipeline shows the usual stages
and returns the prepared draft without calling a model; building it records no audio and no search data. `data/` is
gitignored, so this exists only on the machine where you put it. Delete the folder to use the model again.
