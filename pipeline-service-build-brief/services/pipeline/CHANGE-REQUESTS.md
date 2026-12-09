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
