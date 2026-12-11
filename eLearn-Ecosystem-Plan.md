# eLearn (easy learn): Complete Ecosystem Plan

**Aligned to:** AnitaB.org India, Problem Statement 2: Accessible Learning
**Scope of this document:** teacher, learner, mind-map and NotebookLM-style study studio, online and offline behaviour, pipeline, tech stack (Gemini-first), sync, build tiers, evaluation.
**Repository:** https://github.com/boddusaiganesh4/easylearn.git
**Status:** plan only. Nothing here has been built or benchmarked. Items marked *unverified* need testing before you rely on them.

---

## Contents

1. [Vision and scope](#1-vision-and-scope)
2. [What production systems actually do](#2-what-production-systems-actually-do)
3. [Offline-first architecture: what works and what does not](#3-offline-first-architecture-what-works-and-what-does-not)
4. [Ecosystem at a glance](#4-ecosystem-at-a-glance)
5. [Teacher journey](#5-teacher-journey)
6. [Learner journey and pack delivery](#6-learner-journey-and-pack-delivery)
7. [Pack format and sync rules](#7-pack-format-and-sync-rules)
8. [The 3-level mind map](#8-the-3-level-mind-map)
9. [NotebookLM-style study studio](#9-notebooklm-style-study-studio)
10. [Online vs offline feature matrix](#10-online-vs-offline-feature-matrix)
11. [Build pipeline (free, CPU-friendly)](#11-build-pipeline-free-cpu-friendly)
12. [Tech stack](#12-tech-stack)
13. [Mapping to the problem statement](#13-mapping-to-the-problem-statement)
14. [Differentiators](#14-differentiators)
15. [Build tiers](#15-build-tiers)
16. [Evaluation plan](#16-evaluation-plan)
17. [Risks and open questions](#17-risks-and-open-questions)
18. [Sources](#18-sources)

---

## 1. Vision and scope

**One line:** make a teacher-verified chapter usable by a vernacular-medium learner on a cheap phone, with or without internet.

**Primary learner:** Meena, Class 10, Kannada-medium (or Tamil/Hindi) government school student. Barrier: English-only science material, patchy data, nobody at home to ask.

**Also works for:** Ravi, a blind Hindi-speaking learner using TalkBack or NVDA. Barrier: inaccessible PDFs, image-based equations, unlabelled diagrams. Treat this as proof that the same pack is accessible, not as a second product.

**Quality anchor:** Mrs. Lakshmi, a teacher who creates and verifies the chapter, locks glossary terms and answers escalated questions.

**Scope rule:** one learner group, one barrier, one real chapter, one deeply tested language. Everything else is labelled as a mockup or future work.

---

## 2. What production systems actually do

### Kolibri (Learning Equality), the closest real precedent
- Authoring and learning are separate products. Kolibri Studio lets curriculum experts upload custom content and build assessments; administrators import the resulting channels into the offline platform.
- Studio uses an edit, stage, publish, version workflow. Each publish creates a version that devices can update to.
- Publishing produces a token that is used to import the channel on a device.
- After import, internet is only needed for importing or updating content.
- Content can move peer-to-peer on a local network or by USB drive. Nearby devices can share content or sync usage data.

### DIKSHA (India's national platform)
- Contribute, review, publish flow. Contributors upload files, reviewers accept or reject, and reviewers link published content to textbooks.
- Content can only be published after review, and a reviewer's own content must be reviewed by someone else.
- Federated architecture: participants upload and manage content independently.
- Learners can download in advance and use content offline; downloaded content can be shared so others use it without internet.
- The content editor already offers audio synced with text for read-along.
- Print textbooks carry QR codes that open aligned digital content (4,800+ textbooks reported).

### NotebookLM (features to match)
- Source-grounded assistant built on retrieval, with citations.
- Studio outputs include audio and video overviews, mind maps, slide decks, infographics, data tables, quizzes and flashcards.
- Flashcards and quizzes have an explain button that gives a cited explanation. A Learning Guide style supports tutoring.

### The lesson
Serious systems author online, review, publish a versioned package, and let devices work offline. The teacher-creates-notes idea matches this. Your additions are AI drafting, Indian-language adaptation and built-in accessibility.

---

## 3. Offline-first architecture: what works and what does not

### Standard pattern
- The local device is the source of truth; the network is a background optimisation.
- Three layers: service worker (app shell), local database (IndexedDB or similar), sync engine.
- Cache-first for assets, network-first or stale-while-revalidate for data.
- Queue offline actions and replay them when connectivity returns (Background Sync). Browser scheduling is not guaranteed, so also sync on app open, page visibility and network-change events.
- Conflict resolution is harder than it looks, so design data to avoid conflicts (see section 7).

### What not to rely on a cheap phone for (author's judgement)
- Browser LLMs need large downloads: roughly 750 MB for a 1B model and about 4 GB for a 7B model. Embedding and Whisper-class models are more realistic via transformers.js, and without WebGPU they fall back to slower WebAssembly.
- Browser speech recognition is server-based by default and does not work offline. On-device recognition needs an installed language pack.
- Chrome on Android may list voices that still need a voice pack, so browser text-to-speech for Kannada or Hindi is unreliable.

### Conclusion
- **Generate audio ahead of time** and ship it in the pack.
- **Offline tutoring is retrieval over the pack plus pre-generated Q&A**, not live text generation.
- Heavy AI runs once, at publish time, on a laptop or in the cloud, never on the student's phone.

---

## 4. Ecosystem at a glance

| Part | Who | Runs where | Needs internet? |
|---|---|---|---|
| **Teacher Studio** | Mrs. Lakshmi | Web app, or local mode on her laptop | Fast mode: yes. Local-CPU mode: no, just slower |
| **Pack Builder** | Automatic | Cloud (Gemini free tier) or teacher laptop CPU | Optional |
| **Registry** | Class codes, versioned packs | Small server that validates and stores packs; read-only routes can also be exported to free static hosting | For publishing only |
| **Learner PWA** | Meena, Ravi | Student phone | Only for first download and updates |
| **Glossary Commons** | All teachers (opt-in) | Preview screen only in v1 (mockup tier) | For contributing |

---

## 5. Teacher journey

1. **Create a class.** Choose subject, language and grade. The app issues a class code and QR.
2. **Add sources.** Upload a PDF, photos or scans of pages, paste text, type your own notes, or dictate. (Lecture audio is a later add-on.)
3. **Fix the structure.** The AI proposes chapters and headings; the teacher corrects them. Every paragraph gets a permanent ID, which later powers citations, the mind map and quiz links.
4. **AI generates a draft pack:** translation at the chosen reading level, one-minute summary, worked example, glossary candidates, flashcards, quiz questions, equation readings, figure descriptions, mind map.
5. **Review workspace.** Original and adapted text side by side. Low-confidence sentences are flagged. The teacher edits any block, locks glossary terms and approves. A second reviewer approves if available.
6. **Audio is generated after approval**, to avoid regenerating after every edit.
7. **Preview as a student:** normal view, screen-reader mode and low-bandwidth mode.
8. **Publish.** This creates a versioned, hash-checked pack and assigns it to the class. Students see it on their dashboard.
9. **Monitor and respond.** Class insights and escalated student questions appear. Fix a sentence once, publish v1.1, and devices pick up a small update.
10. **Optional sharing.** Glossary corrections can go to the open Commons.

**Licence note:** NCERT textbooks are CC BY-NC-ND. Adapted (translated) NCERT text is a derivative, so do not redistribute it. Use it locally for demonstration and attribute NCERT. For anything shared, prefer openly licensed content or the teacher's own notes.

---

## 6. Learner journey and pack delivery

### Delivery paths (any one works)
- **Online:** open the link and sign in (email and password since 2026-12-11; originally a class code); the PWA downloads the pack in the background on Wi-Fi.
- **Peer share:** export the pack as a file and pass it by pen drive, WhatsApp or the Android share sheet; import it in the app. *Unverified:* test share-sheet behaviour for your pack size.
- **QR in the textbook:** the class QR can follow the same habit as DIKSHA's energised textbooks.

### Dashboard
New-chapter badge, continue where you left off, offline-ready status, daily recap and teacher notes.

### Inside a chapter
- Three reading levels (original English, standard, simpler) and a side-by-side compare view.
- Audio read-along with sentence highlighting, speed control and sentence replay.
- Tappable glossary terms with plain-language meaning, everyday example and English term.
- Equations as structured text with step-by-step spoken reading.
- Figures with short alt text plus a long description that does not reveal quiz answers.
- Teacher-verified or "check" badges on sentences.
- Study studio tabs (section 9), tutor and quiz.

---

## 7. Pack format and sync rules

### One chapter pack contains
- `manifest.json`: version, language, file hashes, glossary version
- `content.json`: paragraph and sentence IDs, term markers
- `audio/` plus `audio.json`: compressed Opus per sentence and level, with durations
- `mindmap.json`: nodes linked to paragraph IDs
- `glossary.json`; `study.json` (summary, worked examples, flashcards, quiz, comparison tables)
- `media/`: figure images; their short and long descriptions live in `content.json`
- `qa.json`: pre-generated Q&A
- `embeddings.json`: used by the online tutor on the server (not downloaded to phones); offline search runs on the phone over `qa.json` and the text

*Size note:* 20 minutes of speech at 24 kbps is about 3.6 MB, so audio dominates the pack. Measure the real size; do not quote a number you have not measured. A second audio track (for example a dialogue) will push it higher.

### Sync rules (designed to avoid conflicts)
- **Content flows down only.** Packs are read-only on the phone and verified by hash. Updates ship as changed files only.
- **Student data flows up as append-only events** (quiz attempt, word saved, question escalated), each with a unique ID so replays are harmless.
- **One teacher edits a chapter at a time** via a simple lock, so there are no edit conflicts.
- Queue events locally; retry on reconnect, on app open and on visibility change.

### Privacy defaults
- No accounts required; join with a class code and a pseudonymous ID. *(Changed 2026-12-11: students now sign in with an email
  address and password created by their school, so they see only their own classes; event learner ids stay pseudonymous.)*
- Keep student data on the device by default; send only aggregate or consented events.
- Do not send student data to free-tier AI APIs (free-tier content may be used to improve provider products). Check India's DPDP Act rules for children's data with a qualified person.

---

## 8. The 3-level mind map

### Levels
1. **Level 1, subject atlas** (all chapters, cross-chapter bridges): later extension.
2. **Level 2, chapter map:** four to five chunks per chapter, sized for a 360 px phone screen.
3. **Level 3, node card:** plain-language definition, everyday example, Hear it, and Jump to exact paragraph.

### Generation pipeline
1. The LLM extracts concepts and relations section by section.
2. It builds a hierarchy as JSON.
3. **Grounding check:** every node must cite valid paragraph IDs. Nodes without a citation are flagged or dropped.
4. The teacher edits the map in a visual editor and approves it.

### Why the teacher step matters
Research on LLM-generated mind maps found they capture central concepts but struggle with hierarchical organisation and grounding. Other work recommends human-in-the-loop refinement, and notes that validity and multilingual adaptability remain open challenges.

**Evidence caveat:** one higher-education study (n=14) reported about 31.5% lower perceived cognitive load with concept maps. That is a small study with older learners. Treat it as a hypothesis to test with your own students.

### Student-side modes
- Visual tree (SVG), expandable and collapsible.
- Screen-reader outline (ARIA tree) with arrow-key navigation and branch counts.
- Low-bandwidth text hierarchy (graphics hidden).
- Filters: all, exam-important, my weak areas, equations and terms only, memory-test mode (labels hidden until recalled).

---

## 9. NotebookLM-style study studio

| NotebookLM feature | eLearn version | Grounded in | Offline? |
|---|---|---|---|
| Source-grounded chat | Chapter tutor with source chips | Teacher-approved text | Retrieval-only offline |
| Mind map | 3-level map plus ARIA tree | Paragraph IDs | Yes |
| Flashcards and quiz with "explain" | Bilingual flashcards; quiz with hints and "look here" | Paragraph IDs | Yes, pre-generated |
| Study guide and reports | One-minute summary, worked example, comparison tables | Chapter | Yes |
| Learning Guide style | Tutor modes: new to this, guided hints, exam revision | Chapter | Online generation; offline uses saved hints |
| Audio overview | Teacher and student dialogue **with transcript** | Approved text | Yes once generated; defer for MVP |

**Key difference:** NotebookLM grounds in whatever the user uploads. eLearn grounds in **teacher-verified text**, which is stronger for a learning product.

### Tutor rules
- Answer only from retrieved chapter paragraphs; show a source chip that jumps to the paragraph.
- If the chapter does not cover the question, say so and offer Send to teacher.
- Wrong quiz answers never just reveal the answer: link to the source paragraph and offer an easier follow-up.

---

## 10. Online vs offline feature matrix

| Feature | With internet | Without internet |
|---|---|---|
| Download and update packs | Yes | No (use peer share or pen drive) |
| Read chapter, three levels, compare view | Yes | Yes |
| Audio read-along with highlighting | Yes | Yes (pre-generated) |
| Glossary cards, word list | Yes | Yes |
| Equation reading, figure descriptions, screen-reader mode | Yes | Yes |
| Mind map, flashcards, quiz, recap | Yes | Yes |
| Tutor: free-form question | Yes (grounded generation) | Partial: best paragraph plus saved Q&A, no new text |
| Voice question | Browser speech recognition where available (student audio is never sent to Gemini) | Only if an on-device language pack exists; otherwise typed |
| Send question to teacher | Instant | Queued, sent later |
| Progress sync to teacher | Live | Queued |
| Teacher: AI draft generation | Fast (Gemini free tier) | Local-CPU mode, slower, all on the laptop |
| Teacher: review, edit, publish | Yes | Edit offline, publish when connected |

---

## 11. Build pipeline (free, CPU-friendly)

1. Extract text (PDF text layer first, OCR for scans); detect structure, equations and figures.
2. Assign paragraph and sentence IDs.
3. Translate and simplify.
4. **Verify:** numbers and equations unchanged, glossary applied, back-translation check, low-confidence flags.
5. Generate mind map, flashcards, quiz, summary, worked example and FAQ, each with citations.
6. Teacher review and approval.
7. Generate audio and timing data.
8. Build the embedding index and manifest; hash and version the pack.
9. Publish.

### Model options (free, CPU-capable)

| Task | Local CPU option | Online fallback |
|---|---|---|
| Text extraction | PyMuPDF, Tesseract | Gemini vision for equation or figure pages |
| Translation | IndicTrans2 distilled models | Gemini Flash, Bhashini |
| Simplify, Q&A, quiz | Gemma or Sarvam-1 (GGUF, llama.cpp) | Gemini Flash |
| Retrieval | Small multilingual embedder plus FAISS | Gemini embeddings |
| Speech to text | IndicConformer (ONNX, int8) | Gemini transcribe, Bhashini |
| Text to speech | MMS-TTS or AI4Bharat Indic-TTS (check licence) | Gemini TTS |

*Unverified:* actual CPU speeds on your laptop. Benchmark each model on day 1 and swap anything too slow. Gemini free-tier limits change often and are not published per model on the docs page; cache every response. The full Gemini model map and free-tier rules are in section 12.

---

## 12. Tech stack

**Rule:** wherever GenAI is used online or at build time, use the **Gemini API**. Local open models are only the offline or no-key fallback. Facts below were checked against Google's docs in Dec 2026 unless marked *unverified*. Model names and limits change often, so keep every model ID in one config file and copy exact IDs from AI Studio.

### 12.1 Stack by layer

| Layer | Choice | Why | Status |
|---|---|---|---|
| Teacher Studio and Learner PWA | TypeScript, Vite, React (or Preact for a smaller bundle) | One language and one build tool for both apps | Author's choice |
| PWA and service worker | `vite-plugin-pwa` (Workbox, `generateSW` or `injectManifest`) | Generates the manifest and service worker; docs show v1.2.0 | Checked |
| Local database | Dexie.js over IndexedDB | Built for offline-first apps; core library is free. Skip the paid Dexie Cloud add-on | Checked |
| Offline search | MiniSearch (in-memory, fuzzy and prefix, fits small per-chapter corpora). FlexSearch (Apache-2.0) is the alternative if you want an index persisted in IndexedDB | Offline tutor retrieval | Checked. *Unverified:* Hindi, Kannada and Tamil tokenisation quality, so test it |
| Mind map | Markmap (MIT) renders Markdown outlines; add a plain ARIA tree view for screen readers | Teacher edits an outline, student sees the map | Licence checked. *Unverified:* screen-reader behaviour |
| Pipeline | Python 3.11+, `google-genai` SDK, Pydantic, PyMuPDF, Tesseract (scan fallback), ffmpeg | Pydantic schemas feed Gemini structured output | Author's choice |
| Teacher local mode | FastAPI plus SQLite on the teacher's laptop | Works with no hosting | Author's choice |
| Registry and pack hosting | Small FastAPI registry (validates every upload) plus a static export for Cloudflare Pages free plan (20,000 files per site, 25 MiB per file, 500 builds a month) or GitHub Pages | Validation needs a server; serving can be static | Cloudflare limits checked |
| Live tutor proxy | Small FastAPI or serverless function that holds the API key | Never put the key in the browser | *Unverified:* free-host limits |
| Testing | Playwright (offline mode), Lighthouse (PWA audit), axe-core, then manual TalkBack and NVDA | Backs the accessibility claims in the evaluation | Author's choice |

### 12.2 Where Gemini is used

| Task | Model type (ID in config) | Notes |
|---|---|---|
| Bulk text work: translate, simplify, glossary, quiz, flashcards, mind-map draft, FAQ | Flash-Lite (`gemini-3.1-flash-lite` or `gemini-3.5-flash-lite`) | Cheapest and highest daily limit. Free of charge per the pricing page for 3.1 Flash-Lite |
| Hard steps: vision on equation and figure pages, verification, back-translation check | Flash (`gemini-3.5-flash` is listed free; `gemini-3.8-flash` and `gemini-3.6-flash` are the current stable Flash models) | One third-party source reports 20 requests a day on 3.8 and 3.6 Flash. Check AI Studio |
| PDF ingestion | Same models, PDF sent through the Files API | PDFs up to 50 MB or 1,000 pages; about 258 tokens a page; uploaded files kept 48 hours. Google does not document OCR accuracy on scans, so test and keep PyMuPDF and Tesseract as fallback |
| Structured output | Pydantic model passed as a JSON schema in the request config | Output is valid JSON, not necessarily correct: check that cited paragraph IDs exist, numbers match and enums are legal |
| Audio for chapters | `gemini-3.8-flash-lite-tts` or `gemini-3.8-flash-tts` | Both support Hindi, Kannada, Tamil, Telugu, Marathi, Bengali, Gujarati, Malayalam, Odia, Punjabi and Assamese; Urdu is not listed. Default output is 24 kHz WAV, so convert to a small compressed format with ffmpeg. *Unverified:* free-tier status of the 3.8 TTS models (the pricing page lists only the older 3.1 Flash TTS Preview as free), and Kannada and Tamil voice quality, so listen with a native speaker |
| Spoken questions and teacher voice notes | Not used in v1 | Student audio would go to the free tier, which the rules forbid; v1 uses the browser's speech recognition. `gemini-3.5-transcribe` exists (free-tier status unverified) for a later, teacher-only use |
| Embeddings | `gemini-embedding-2`, 768 dimensions | Text input is free; the default is 3,072 and 768 is a documented size. Use task prefixes in the text. `gemini-embedding-001` is the text-only alternative and uses `task_type` |
| Live online tutor | Flash-Lite with retrieved paragraphs in the prompt | System instruction: answer only from the supplied paragraphs and cite their IDs; otherwise say "not in this chapter" |

**Design consequence for offline:** Gemini embeds a query only online. Offline, the tutor therefore uses MiniSearch over paragraphs plus lexical matching against the pre-generated Q&A. The embedding index is used at build time (clustering, duplicate checks) and by the online tutor.

### 12.3 Free-tier rules (non-negotiable)

1. **No student data to Gemini.** The pricing page marks all free-tier content as used to improve Google's products. Send only teacher-approved textbook text.
2. **Do not link billing** to the project, so a quota change can never become a charge.
3. **Key stays server-side** in the pipeline or the proxy. Rate-limit the proxy per class code.
4. **Cache everything** by a hash of model, prompt and input. A re-run must cost zero calls.
5. **Checkpoint the pipeline** per section so a 429 means "resume tomorrow", not "start over". Limits count requests per project (not per key) and reset at midnight Pacific.
6. **Back off on 429** with exponential delay; fall back to the local model for non-critical steps.
7. **Batch API is not on the free tier.** Use a rate-limited queue instead.
8. **Put the chapter text first in every prompt.** Implicit caching is on by default for 2.5 and newer models, but needs at least 4,096 input tokens on 3.8 and 3.6 Flash.
9. **Use low thinking** for bulk steps (the docs expose a thinking level setting) and keep higher thinking for verification.
10. **Wrap the SDK in one adapter module.** The current quickstart uses the Interactions API (`client.interactions.create`), while the structured-output page still shows `generate_content`. One adapter means an API change touches one file. Pin the SDK version.
11. **Do not use 2.5 models.** The docs list them as available only to past users, and a third-party source says they were shut down in Oct 2026.

### 12.4 Call budget per chapter (author's estimate, not measured)

About 40 Flash-Lite calls (translate and simplify in 10 to 12 section chunks each, glossary, mind map, quiz, flashcards, FAQ, alt text) plus up to 5 Flash calls for vision and verification, plus one TTS call per section. Against a reported 500 Flash-Lite requests a day, one chapter fits in a day with room for retries. Measure on day 1 and adjust.

### 12.5 Repository and build layout

**Repository:** https://github.com/boddusaiganesh4/easylearn.git (public). It holds the shared contracts first and the four services as they are built.

```
/contracts            JSON Schemas, OpenAPI files, brand tokens, golden sample packs (shared, read-only for builders)
/tools                validators, fake servers, sample-data builders (shared, read-only for builders)
/reference-snippets   pack-hash and Gemini-adapter code references (shared, read-only)
/services/pipeline    AI-1: Python build steps and Gemini adapter
/services/studio      AI-2: teacher API and web app
/services/platform    AI-3: registry, tutor gateway, evaluation scripts (and /.github CI)
/services/learner     AI-4: student PWA
/briefs               the build briefs (one per AI) and the integrator guide
```

**How the build is split:** four AIs each build one service from their own brief, in parallel, on their own branch (`ai-1-pipeline`, `ai-2-studio`, `ai-3-platform`, `ai-4-learner`), touching only their service folder. The shared folders are pushed to the repository root first so every AI reads the same contract files. A fifth step (the integrator guide) merges the branches and runs the end-to-end test. Each AI receives only its own brief from `/briefs` (`AI-1_pipeline_BUILD.md`, `AI-2_studio_BUILD.md`, `AI-3_platform_BUILD.md`, `AI-4_learner_BUILD.md`; `AI-5_integrator_GUIDE.md` for merging) plus access to this repository. The shared folders must be pushed as plain folders, not as a zip, because an AI cannot browse inside a zip on GitHub.

### 12.6 Local fallback (no key, no internet)

The pipeline can run with the local models in section 11 (IndicTrans2, Gemma or Sarvam via llama.cpp, MMS-TTS). It is slower and weaker in lower-resource languages, so use it for demos and quota outages, not as the main path.

---

## 13. Mapping to the problem statement

| Problem statement example outcome | eLearn feature |
|---|---|
| Content in the learner's language at the right reading level | Pipeline steps 3 and 4; three reading levels |
| Text-to-speech, speech-to-text and study aids for visual, hearing or reading disabilities | Pre-generated audio, transcripts for audio dialogue, screen-reader mode, dyslexia options |
| Personalised tutor that adapts to pace and prior knowledge, works on a low-end phone or offline | Tutor modes; retrieval-only offline answers; small packs |
| Summaries, worked examples, practice questions and visuals | Summary, worked example, quiz, flashcards, mind map, tables |
| **Strong entry:** one learner, one barrier, real material, before and after | Meena; English-only science material; one real chapter; a real pilot |

---

## 14. Differentiators

1. **Language Ladder.** Bridge into English instead of replacing it. Start with mostly the learner's language plus English key terms, then raise the English share as quiz results improve. Measure it as the share of English terms recognised, week 1 vs week 4.
2. **Teacher-Verified Glossary Commons.** Every teacher correction becomes a locked, attributed term in a shared, openly licensed regional science glossary. Each chapter improves the next one.
3. **Misconception-aware feedback.** A wrong answer maps to a known misconception, and the tutor addresses that specific idea.
4. **Voice-only mode** for learners with low reading literacy.

---

## 15. Build tiers

**Must be real**
- Teacher Studio: upload, draft, review, publish
- Pack builder
- Learner PWA: reader, audio, quiz, offline use
- Retrieval-only offline tutor
- Grounded mind map, Levels 2 and 3

**Should be real**
- Glossary lock, flashcards with explain, class insights
- Version updates, escalated questions

**Mockup only (clearly labelled)**
- Audio dialogue, cross-chapter atlas
- Glossary Commons sharing, Language Ladder beyond one demo flow

**Pilot**
- Pre/post test with a one-week delayed retention check
- Plain machine translation as the baseline
- Real screen-reader recordings for Ravi

---

## 16. Evaluation plan

- **Comprehension:** the same 10 multiple-choice and 3 short-answer questions before and after; one group on plain machine translation, one on eLearn; 10 or more learners if possible.
- **Retention:** repeat a short quiz one week later.
- **Translation quality:** chrF++ against a human reference on about 50 sentences, plus native-speaker adequacy and fluency ratings.
- **Speech recognition:** word error rate on about 20 recorded clips.
- **Tutor:** faithfulness and citation accuracy on about 30 questions; report the hallucination and out-of-scope refusal rates.
- **Mind map:** share of nodes with a valid paragraph citation; teacher edit rate.
- **Access:** time to find a fact; task success with TalkBack or NVDA on equations and figures.
- **Honesty:** report small samples as small, with limitations. Do not claim results you did not measure.

---

## 17. Risks and open questions

| Risk | Mitigation |
|---|---|
| Garbled Hindi or Kannada from PDFs with legacy fonts | Test extraction on day 1; use OCR fallback |
| Weak local simplification in lower-resource languages | Use Gemini plus human review there |
| Slow text-to-speech on CPU | Pre-generate everything |
| Free-tier quota changes | Cache every response; keep a local fallback |
| Gemini model IDs or API shape change | Model IDs in one config file; single SDK adapter; pinned SDK version |
| Free-tier data used to improve Google products | Send only teacher-approved textbook text; never student data |
| No native reviewer or student access for the chosen language | Switch to the language where you can get both |
| Scope creep | Protect the one end-to-end flow |
| Licence limits on source text | Use openly licensed material or teacher-authored notes for anything shared |
| Children's data | No accounts, local-first data, legal review of DPDP obligations |

---

## 18. Sources

**Kolibri and Learning Equality**
- Kolibri overview: https://learningequality.org/kolibri/
- Studio workflow (edit, stage, publish, version): https://www.mintlify.com/learningequality/studio/introduction
- Content library and offline use: https://www.mintlify.com/learningequality/kolibri/features/content-library
- Channel tokens and publishing: https://community.learningequality.org/t/kolibri-studio-how-can-i-add-my-own-resources-into-kolibri/2050
- Peer-to-peer sync: https://docs.google.com/presentation/d/1pYfCm3dXPFzutWR97pxFNmsB_GZIse6ykKOcaz1TsRU/htmlpresent

**DIKSHA**
- Contributions workflow release notes: https://devqa.oci.diksha.gov.in/help/release-notes/pdf/DIKSHA-Release-Notes-V-2.7.0.pdf
- Content review: https://diksha.gov.in/help/reviewer/review-content/content-review.html
- Reviewer FAQ: https://diksha.gov.in/help/faqs/reviewer/
- Platform structure and offline access: https://pib.gov.in/FactsheetDetails.aspx?Id=150639
- Content editor (read-along): https://diksha.gov.in/help/creator/understand-content-editor-tool/
- QR energised textbooks: https://obj.diksha.gov.in/ntp-content-production/homepage/prod/pdfdata/Secretary_DoSEL_Presentation_World_Bank_Webinar.pdf
- NCERT licence: https://diksha.gov.in/about-us/

**NotebookLM**
- Feature overview: https://www.digitalocean.com/resources/articles/what-is-notebooklm
- Flashcards, quizzes, explain: https://blog.google/technology/google-labs/notebooklm-student-features/
- Learning Guide: https://tech.yahoo.com/ai/articles/googles-notebooklm-just-got-more-151419668.html

**Offline-first and on-device AI**
- Offline-first frontend: https://blog.logrocket.com/offline-first-frontend-apps-2025-indexeddb-sqlite/
- Local-first PWA layers: https://blog.openreplay.com/local-first-pwa-architecture/
- Sync scheduling caveats: https://gravitee.io/corpus/gen-2303/web-development/progressive-web-app-architecture-and-offline-first-design.html
- Conflict resolution: https://alamb-hex.github.io/blog/2026/01/21/building-true-offline-first-pwas
- Browser LLM sizes: https://jvoltci.github.io/mosaic/edge-ai/browser/webgpu-webllm
- WebAssembly fallback: https://blog.logrocket.com/voice-ai-agent-browser/
- Web Speech API: https://developer.mozilla.org/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API
- Browser voice availability: https://readium.org/speech/docs/WebSpeech.html

**Mind maps**
- LLM mind map evaluation: https://repository.tudelft.nl/file/File_86709375-2f91-4a4a-964b-e30c92988335
- Human-in-the-loop concept maps: https://ceur-ws.org/Vol-4010/itb25_s1p1.pdf
- Systematic review of concept map generation: https://web3.arxiv.org/abs/2509.14554?context=cs
- Cognitive load study (n=14): https://preview.aclanthology.org/setup/2025.bea-1.58

**Gemini API (checked Dec 2026)**
- Models: https://ai.google.dev/gemini-api/docs/models
- Pricing and free tier: https://ai.google.dev/gemini-api/docs/pricing
- Rate limits: https://ai.google.dev/gemini-api/docs/rate-limits
- Structured output: https://ai.google.dev/gemini-api/docs/structured-output
- Speech generation (TTS): https://ai.google.dev/gemini-api/docs/speech-generation
- Embeddings: https://ai.google.dev/gemini-api/docs/embeddings
- Document (PDF) processing: https://ai.google.dev/gemini-api/docs/document-processing
- Context caching: https://ai.google.dev/gemini-api/docs/caching
- Text generation quickstart: https://ai.google.dev/gemini-api/docs/text-generation
- Third-party free-tier limits (unverified): https://www.scriptbyai.com/gemini-api-free-tier-limits/

**Frontend and hosting**
- vite-plugin-pwa: https://vite-pwa-org.netlify.app/guide/
- Dexie.js: https://dexie.org/
- MiniSearch: https://github.com/lucaong/minisearch
- FlexSearch: https://github.com/nextapps-de/flexsearch
- Markmap (MIT): https://github.com/markmap/markmap
- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits/

**Free AI tier**
- Gemini API free tier summary (check AI Studio for current limits): https://apidog.com/blog/gemini-api-free-tier/
