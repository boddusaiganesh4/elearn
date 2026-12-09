# HANDOFF: AI-1 Pipeline service

## Identity
- Lane: AI-1. Service: pipeline (FastAPI). Port: 8101. Branch: `ai-1-pipeline`. Folder: `services/pipeline/` only.
- Date (UTC): 2026-12-06.

## How to run
```bash
python3 -m pip install -r tools/requirements.txt
cd services/pipeline
python3 -m pip install -e ".[dev]"
cp .env.example .env            # LLM_PROVIDER=fake by default
python3 -m uvicorn app.main:app --port 8101
curl localhost:8101/v1/health   # {"status":"ok","provider":"fake","version":"1.0.0"}
```
Needs `ffmpeg` on PATH (the sandbox used the static binary from the `imageio-ffmpeg` pip package; `ffprobe` is optional, durations then come from `ffmpeg -i`).
Verified: the server started from `.env.example` values only and answered `/v1/health`.

## How to test
```bash
python3 tools/validate_contracts.py
python3 tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict   # and v2
python3 tools/validate_pack.py contracts/fixtures/invalid-hash-mismatch.zip  # must fail
cd services/pipeline && python3 -m pytest tests -q && ruff check .
```
Output of the shared checks (last lines):
```
ok   schema mindmap.schema.json
ok   schema qa.schema.json
ok   schema study.schema.json
ok   schema tutor.schema.json
ok   openapi pipeline.yaml
ok   openapi registry.yaml
ok   openapi studio-api.yaml
ok   openapi tutor-gateway.yaml
0 error(s), 0 warning(s)
0 error(s), 0 warning(s)
ERROR size mismatch: content.json
ERROR hash mismatch: content.json
2 error(s), 0 warning(s)
```
`ruff check .` printed `All checks passed!`.

pytest (`-v`, last line `59 passed in 20.21s`):
```
tests/test_api.py::test_health_and_quota_match_contract PASSED
tests/test_api.py::test_request_id_is_echoed_and_generated PASSED
tests/test_api.py::test_source_upload_matches_contract PASSED
tests/test_api.py::test_plain_text_and_scan_sources PASSED
tests/test_api.py::test_pdf_without_text_layer_needs_ocr PASSED
tests/test_api.py::test_negative_upload_cases PASSED
tests/test_api.py::test_declared_oversize_body_is_rejected_early PASSED
tests/test_api.py::test_unknown_resources_are_problems PASSED
tests/test_api.py::test_job_request_validation_problems PASSED
tests/test_api.py::test_unhandled_exception_returns_500_problem_without_stack PASSED
tests/test_api.py::test_draft_and_job_responses_match_contract PASSED
tests/test_api.py::test_artifact_download_is_a_zip_with_exact_paths PASSED
tests/test_api.py::test_artifact_conflict_for_unfinished_and_draft_jobs PASSED
tests/test_api.py::test_build_rejects_unapproved_draft_and_missing_version PASSED
tests/test_api.py::test_build_rejects_invalid_drafts PASSED
tests/test_api.py::test_idempotency_same_key_same_job PASSED
tests/test_api.py::test_cancel_returns_job_and_finished_jobs_stay_finished PASSED
tests/test_flow.py::test_end_to_end_sample_pdf_to_strict_valid_pack PASSED
tests/test_flow.py::test_build_options_audio_levels_and_embeddings PASSED
tests/test_flow.py::test_ten_page_pdf_full_run_is_fast PASSED
tests/test_flow.py::test_percent_is_monotonic_and_stages_advance PASSED
tests/test_flow.py::test_idempotency_for_draft_jobs PASSED
tests/test_flow.py::test_quota_pause_then_resume_without_duplicates_or_repeated_requests PASSED
tests/test_flow.py::test_quota_exhausted_exception_carries_retry_at PASSED
tests/test_flow.py::test_restart_mid_build_resumes_from_checkpoint PASSED
tests/test_flow.py::test_cancel_queued_and_running_jobs PASSED
tests/test_flow.py::test_cancelled_paused_job_does_not_resume PASSED
tests/test_flow.py::test_source_without_text_fails_the_job_clearly PASSED
tests/test_stages.py::test_equation_detection_rules PASSED
tests/test_stages.py::test_pdf_with_equation_and_figure_becomes_structured_content PASSED
tests/test_stages.py::test_build_with_figures_needs_the_draft_media PASSED
tests/test_stages.py::test_verify_flags_numbers_units_formulae_and_locked_terms PASSED
tests/test_stages.py::test_back_translation_difference_flags_the_sentence PASSED
tests/test_stages.py::test_invalid_study_pieces_are_dropped_with_flags_and_fallbacks PASSED
tests/test_stages.py::test_fallback_mindmap_shape PASSED
tests/test_stages.py::test_figure_description_that_reveals_a_quiz_answer_is_flagged PASSED
tests/test_stages.py::test_local_provider_reports_missing_models_and_fails_clearly PASSED
tests/test_stages.py::test_local_provider_job_fails_with_upstream_unavailable_and_benchmark_runs PASSED
tests/test_stages.py::test_gemini_returns_validated_output_and_counts_requests PASSED
tests/test_stages.py::test_gemini_429_waits_then_raises_quota_exhausted PASSED
tests/test_stages.py::test_gemini_recovers_from_a_single_429_and_retries_5xx_with_backoff PASSED
tests/test_stages.py::test_gemini_daily_budget_raises_quota_exhausted_before_calling PASSED
tests/test_stages.py::test_gemini_repairs_once_then_gives_up PASSED
tests/test_stages.py::test_disk_cache_makes_a_rerun_free PASSED
tests/test_stages.py::test_gemini_embeddings_are_768_and_normalised_and_tts_returns_wav PASSED
tests/test_stages.py::test_missing_key_is_upstream_unavailable_not_a_crash PASSED
tests/test_stages.py::test_fake_provider_is_deterministic_and_embeddings_are_unit_vectors PASSED
tests/test_units.py::test_sentence_splitter_basics PASSED
tests/test_units.py::test_sentence_splitter_keeps_abbreviations_decimals_and_initials_together PASSED
tests/test_units.py::test_sentence_splitter_handles_danda PASSED
tests/test_units.py::test_id_minting_is_stable_and_follows_reading_order PASSED
tests/test_units.py::test_checkpointed_ids_are_reused_on_rerun PASSED
tests/test_units.py::test_nfc_normalises_and_keeps_zwj_zwnj PASSED
tests/test_units.py::test_number_checker PASSED
tests/test_units.py::test_term_marker_insertion PASSED
tests/test_units.py::test_term_markers_prefer_longer_terms_and_respect_latin_word_boundaries PASSED
tests/test_units.py::test_term_marker_keeps_zwj_inside_term PASSED
tests/test_units.py::test_content_hash_matches_golden_manifest PASSED
tests/test_units.py::test_slug_and_ulid_helpers PASSED
============================= 59 passed in 20.21s ==============================
```

Additional manual checks that were run and passed:
- A real `uvicorn` process (port 8101): sample PDF -> draft -> approved -> build; the process was killed with SIGKILL after 8 audio files existed,
  restarted, and the job finished (`after restart: succeeded done 100`); the zip passed `python3 tools/validate_pack.py pack.zip --strict` with `0 error(s), 0 warning(s)`.
- Fake-provider request counts for the sample chapter (7 sentences): draft job 8 requests; build job 15 requests (14 TTS + 1 embedding).
- 10-page PDF (about 70 sentences): draft + build + strict validation completed well inside 2 minutes (test `test_ten_page_pdf_full_run_is_fast`, whole test file ran in 14 s).

## Acceptance checklist (Part 3, section 10)
- [x] `uvicorn app.main:app --port 8101` starts with only `.env.example` values (checked with a real process).
- [x] Own loop over every endpoint against `pipeline.yaml` (`tests/test_api.py`, `contract_errors` / `response_errors` use the OpenAPI file and the JSON Schemas); no contract violations. Not schemathesis itself (not installed), so property-based fuzzing was not done.
- [x] Full draft and build run on the fake provider completes in under 2 minutes for a 10-page PDF.
- [ ] With a real key (human-run, optional): **not done**, no Gemini key in this environment. No real request counts exist.
- [~] `LLM_PROVIDER=local`: every task fails clearly with `local model not installed: ...` (tested), audio/embedding stages skip with a warning when only those models are missing, and `tools-local/benchmark.py` runs and prints "not installed" (tested). **Not verified with any real local model** (none installed): llama.cpp generation, MMS-TTS and the sentence embedder paths are unexecuted code. IndicTrans2 is not wired (see Decisions).
- [x] README explains run, test, env, known limits. HANDOFF.md is up to date.

## Decisions (where the docs were silent or ambiguous)
1. `DATA_DIR` defaults to `./data/pipeline`; the Ref 02 layout (`sources/`, `jobs/`, `drafts/`, `artifacts/`) sits directly inside it. Extra files: `jobs.sqlite3`, `llm-usage.json`, `drafts/{draftId}.media/`.
2. The LLM disk cache is per job (`jobs/{jobId}/llm-cache/`), as the layout says. A new job for the same source does not reuse an older job's cache.
3. Fake provider quota: after `FAKE_QUOTA_AFTER` requests the next request raises `QuotaExhausted` with `retry_at = now + 1 s`; the scheduler (0.5 s tick) then calls `release_pause()` (counter reset) and requeues. Real Gemini uses next midnight America/Los_Angeles, or `Retry-After`.
4. Request counting: only real provider requests count (cache hits do not); a repair call counts as a request. Count is persisted in `llm-usage.json` (Pacific day).
5. Glossary runs before translation (so locked terms can go into the translate prompt); proposed terms are not passed to the translate prompt. Markers are inserted for locked and proposed terms by string match. A term whose English form never occurs in the chapter is dropped (it cannot cite a paragraph); this includes teacher-locked terms that the chapter does not use.
6. Number/unit/formula problems are flagged in `verify` (`number_mismatch`, sentence `flagged`, confidence 0.3), not repaired by re-asking. Id/count/empty-text problems in a translation batch trigger the adapter repair; if still invalid the batch is retried sentence by sentence; a sentence that still fails keeps its English text, `flagged`, confidence 0.1, with a `low_confidence` flag.
7. Equation paragraphs: the raw equation text is the single sentence (standard = simple = source, never sent to the model for translation); `content.equations[]` come from the hard model (fake: latex = raw text). `equation_mismatch` compares the digits of the raw text with the digits of the returned LaTeX. A figure without a printed caption gets the sentence "Figure N." (CR 4).
8. A build is refused at `POST /v1/jobs` with 422 if media for the draft's figures is not in the pipeline store (CR 1) or if a dry-run pack fails `validate_pack.py --strict` (so errors surface immediately instead of after audio generation).
9. `manifest.title` = `content.title.source` (as in the golden pack); `clientBytes` = sum of client files plus `manifest.json`; `generator.models` = model ids recorded by the provider during audio/embedding (checkpointed in `models.json` so a resumed build keeps them); fake gives `["fake-embed","fake-tts"]`.
10. Unusable AI output after the repair attempt fails the job with code `schema_mismatch`; an unreachable provider gives `upstream_unavailable`; unexpected bugs give `internal_error` (details only in the service log). Draft jobs end with `stage: done`, `percent: 100`.
11. Leak check (P6) is skipped when the chapter has no figures; code also compares each quiz's correct option text with each figure description. Leaks raise a `missing_citation` flag (the only suitable kind in the schema) on the figure paragraph. Dropped study items also raise `missing_citation` flags naming the item.
12. If a mind map is invalid twice, a chunks-only map is built in code from the chapter text (plus flag); if fewer than 2 Q&A items survive, the rest are built from glossary definitions or paragraph text (plus flag), because `qa.schema.json` needs at least 2 items.
13. Sentence splitting is a small rule-based splitter (no pysbd): abbreviations list, initials, decimals, list numbers, and the Devanagari danda.
14. OCR: Tesseract (via `pytesseract`) when the binary and package exist, otherwise the hard model reads the page image (`ocr_page` task). OCR pages and suspected legacy-font PDFs raise an `ocr_uncertain` flag. Per page: fewer than 40 characters means OCR for that page.
15. Gemini adapter uses `generate_content` with `response_schema`, `ThinkingConfig(thinking_level)`, `embed_content` (768 dims, task prefixes, L2 normalised in code) and TTS through `generate_content` with audio modality (raw PCM wrapped as WAV). This was checked only against a stub client.
16. Local provider routes every generate task through llama.cpp (`LOCAL_LLM_GGUF`, JSON-schema grammar). `LOCAL_TRANSLATE_MODEL` (IndicTrans2) is read but not wired. Local output caps sentence confidence at 0.7 and adds a `low_confidence` flag per paragraph.
17. Idempotency: the key is looked up before any other check, so a repeat of an accepted request returns 200 with the first job even if the body differs.
18. Extra request bodies fields are rejected (422) on job requests, matching `additionalProperties: false` in the OpenAPI file; unknown fields in a draft are caught by `draft.schema.json`.

## Deviations and change requests
No deviations from the contract files. Five change requests are written in `CHANGE-REQUESTS.md` (copied here):

# Change requests (pipeline, AI-1)

Nothing in `contracts/`, `tools/` or `reference-snippets/` was edited.

1. **Severity:** normal
   **Affects:** `contracts/openapi/pipeline.yaml` (BuildJobRequest), studio and pipeline lanes.
   **Problem:** A figure's image is created during the draft job, but `BuildJobRequest` carries only the draft JSON, so a build has no
   way to receive the media files that `content.figures[].file` points to ("copy media" in Ref 06 4.3).
   **Proposal:** (additive) either an optional `mediaFrom: draftId` hint, or let studio upload edited media with `POST /v1/drafts/{draftId}/media`.
   **Workaround:** The pipeline stores media next to the draft (`drafts/{draftId}.media/`) and a build looks it up by `draft.draftId`. If a
   draft with figures has no stored media, `POST /v1/jobs` answers 422 `validation_failed` naming the missing files.

2. **Severity:** normal
   **Affects:** Ref 02 section 5 (env vars) versus Ref 05 section 7.
   **Problem:** Ref 06 says "exactly the variables for pipeline in Ref 02", but the `local` provider needs `LOCAL_TRANSLATE_MODEL` and `LOCAL_LLM_GGUF`
   (named in Ref 05 section 7) and an embedder path.
   **Proposal:** Add `LOCAL_TRANSLATE_MODEL`, `LOCAL_LLM_GGUF`, `LOCAL_EMBED_MODEL` to the Ref 02 table (pipeline only, all optional).
   **Workaround:** They are in `.env.example`, clearly marked "LLM_PROVIDER=local only"; the default run never reads them.

3. **Severity:** normal
   **Affects:** Ref 02 section 5 / section 6 (storage).
   **Problem:** `DATA_DIR` default is "./data/<service>" but the pipeline layout is written as "DATA_DIR/pipeline".
   **Proposal:** State one rule. **Workaround:** default `DATA_DIR=./data/pipeline` and the layout sits directly inside it.

4. **Severity:** normal
   **Affects:** `content.schema.json` Paragraph.sentences (minItems 1) and Ref 04.
   **Problem:** Equation and figure paragraphs must hold at least one sentence, but Ref 04 does not say what the source sentence of a figure
   without a caption is, or of a bare equation.
   **Proposal:** Allow empty `sentences` for kinds equation and figure, or define the rule. **Workaround:** the equation's raw text is the sentence (copied
   unchanged to standard and simple); a figure uses its printed caption, else the label "Figure N.".

5. **Severity:** normal
   **Affects:** Ref 05 sections 1 and 2 (model ids, SDK shape).
   **Problem:** Model ids (for example `gemini-3.8-flash-lite-tts`) and the SDK shape (Interactions API versus `generate_content`) are marked "verify" and could not be verified without a key.
   **Proposal:** The integrator confirms them with the day-1 smoke test. **Workaround:** `app/llm/gemini.py` uses `generate_content`, `embed_content` and TTS through
   `generate_content`; ids come only from env vars.


## Known limitations
- No real Gemini, TTS, Tesseract, llama.cpp, MMS-TTS or sentence-embedder run. Day-1 smoke test (Ref 05 section 6) not done.
- Multi-column PDFs are read in stream order (not re-sorted), which can mix columns.
- Equation and figure detection are heuristics; the math-symbol rule needs one of the symbols `= → ⇌ ∑ ∫ √ ≈ ≤ ≥ × ÷ ±` and at most one plain lowercase word.
- Audio durations of the fake provider are about 0.51 s (Opus pre-skip), not exactly 500 ms.
- The job table is SQLite with one worker thread; jobs run one at a time (by design).
- `git push` of the branch was not possible from the sandbox (no credentials); the commit exists locally.

## Things the integrator must verify manually
- Real Gemini: model ids exist for the key, limits, `DAILY_REQUEST_BUDGET`, structured output, thinking level, embedding dimensions (768) and norm, TTS voice and language quality (native speaker), a scanned page through the hard model, and a real 429 mapping to `paused_quota`.
- The Hindi text and audio quality of any real chapter (the golden Hindi is AI-written and unreviewed).
- Studio integration: it must send `version` on build jobs and keep the `draftId` returned by the draft job (media lookup, CR 1).
- Registry integration: upload the zip from `GET /v1/jobs/{id}/artifact` unchanged.

## Files created
`services/pipeline/`: `README.md`, `HANDOFF.md`, `CHANGE-REQUESTS.md`, `pyproject.toml`, `.env.example`, `.gitignore`,
`app/` (`main.py`, `config.py`, `models.py`, `errors.py`, `api/{health,sources,jobs,drafts}.py`, `jobs/{store,runner,context,draft_job,build_job}.py`,
`stages/{extract,segment,assemble,flags,glossary,translate,verify,study,audio,embed,package}.py`, `llm/{adapter,fake,gemini,local,prompts,schemas}.py`, `llm/prompts/*.md` (11 templates),
`util/{nfc,ids,terms,numbers,hashing,ulid,timeutil,textsplit,contracts,log}.py`), `tests/` (`conftest.py`, `test_units.py`, `test_api.py`, `test_flow.py`, `test_stages.py`), `tools-local/benchmark.py`.
Note: figure extraction lives in `stages/extract.py` (the spec lists a separate `figures.py`; there is no such file).
