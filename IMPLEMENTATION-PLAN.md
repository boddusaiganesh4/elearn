# Implementation plan: turning the mockups into the real product

Written 2026-12-22. It covers the teacher dashboard (`services/studio`), the student app (`services/learner`, web and Android), and the
pipeline, registry, tutor and contract changes they need. Nothing in this plan is built yet.

## 0. Read this first

### 0.1 The design references

**Open these before building any screen. The mockups are the reference for how the UI looks.**

| Reference | What it gives | How to open |
|---|---|---|
| [mockups/index.html](mockups/index.html) | Every student screen, at phone size, clickable, with a screen list at the side | Double-click. Add `#<address>` to go to a screen, for example `index.html#read~aa` |
| [mockups/teacher.html](mockups/teacher.html) | The teacher dashboard: today's website with the additions marked **New** | Double-click. **Mark what is new** shows or hides the marks |
| [UI-ENHANCEMENT-PLAN.md](UI-ENHANCEMENT-PLAN.md) | The behaviour rules: sizes, wording, states, bugs, what each screen must do | Referred to below as **UI §** |
| [mockups/README.md](mockups/README.md) | What in the mockup is made up | |

Page pictures in the mockups need `.venv\Scripts\python.exe mockups\render-book.py` with `TestBook.pdf` in the root. Neither the PDF nor the
pictures may be committed (the repository is public).

### 0.2 How to use the mockups

1. **Looks and layout:** follow the mockup. Open the screen at its address, at 360 × 800 and 412 × 915, and compare with what you built.
2. **Behaviour** (offline, errors, Back, accessibility): follow UI §. Where the two disagree, ask.
3. **Do not copy the mockup's code.** It is plain HTML and JavaScript with made-up data. Rebuild each screen in React with the app's own
   components, `design/tokens.css`, and both languages in `i18n/`.
4. **Teacher website: add, do not redesign.** Sidebar, dashboard, class list, board, seven steps and three panels stay as they are.
5. A screen is finished only with its **loading, empty, offline and error** states (UI §5).

### 0.3 Things the mockups pretend

| In the mockup | In the real product |
|---|---|
| Chapter 4 explanations, written by hand | A new AI step, checked by the teacher (phase 8) |
| "21 of 32 students have it" | Needs a download receipt from the phone (phase 7) |
| A phone notification for a new chapter | No push messaging exists. The "New from your teacher" card is what gets built |
| English as the default chapter language | Real only after phase 9. Until then chapters show in the class language |
| Voice question and voice message | Needs a speech plugin and permission. Speech becomes text; no recording is sent |
| Sample tools ("Coming later") | Stay samples |
| "Mark what is new" highlights (`.is-new`, `.new-tag`) | Do not ship |

## 1. Where the code stands

| Part | Today | Missing for the mockups |
|---|---|---|
| Student app | Home, one chapter screen (Read, Ask, Study), study tools, Review, Progress, Settings, offline storage (Dexie, version 2), sign-in | Learn/Read/Ask layout, class → subject → textbook screens, original pages, teacher chat, language switch |
| Teacher website | Classes, chapter board, upload → draft → review → approve → build → publish, members, insights, Commons | Section, textbooks, chapter numbers, page review, publish to several classes, delivery count, chat view |
| Pipeline | Extract → ids → translate → verify → generate, then audio and packaging. At most 12 cards and 8 questions | Page explanations and modes; page numbers in the chapter; page pictures in the download |
| Registry | Stores packs, serves class index and files | New fields; any access control for restricted material |
| Tutor gateway | Answers in the chapter's language | Answering in a chosen language |
| Contracts | No page numbers, textbook, section or second language | All of these, added without breaking old apps |

Facts in the code that shape the plan:

- Page numbers exist inside the pipeline (`stages/segment.py`) and are dropped when the chapter is assembled.
- A paragraph joined across a page break is given the **later** page. Keep the first page as well.
- Saving a draft may not change English source text or add, remove or reorder paragraphs
  ([draft-rules.ts](services/studio/src/lib/service/draft-rules.ts)). Page review needs a narrow exception (phase 8).
- Share chapter, Save progress and Save picture all end in a browser download link, which does nothing in the Android app (Share chapter
  tries the browser's share call first). One fix solves B1–B3.
- Figure extraction keeps watermarks, borders and slivers (one real 18-page run gave 127 "figures"). The teacher preview already filters
  them (`decoration()` in `api/preview.py`); extraction should use the same filter.
- The English summary, cards, quiz, Q&A, tables and glossary meanings are **already generated** into the draft, but never published, not
  updated by teacher edits, and there is no English mind map.
- `redistributable: false` is checked **only by the student app**. The contract says the registry must refuse such packs outside the class; it
  does not. Their files are public by address.

## 2. Decisions needed from you

The plan assumes the recommended answer.

| # | Question | Recommended | Blocks |
|---|---|---|---|
| D1 | May teachers upload NCERT or other restricted books, and may students see the original pages? | Decide before real students use it. Build the access check in 3.5 either way | Phase 8 release |
| D2 | How are a student's subjects grouped into "Class 6 – A"? | By grade and section of the classes the student belongs to | Phase 7 |
| D3 | Where does a textbook's chapter list come from? | The teacher types or pastes the titles, one per line | Phase 7 |
| D4 | On an explained page, what is the chapter text? | The explanation replaces the book's sentences, so audio, tutor, cards and quiz use it. The book's own words stay visible as the page picture | Phase 8 |
| D5 | What happens to chapters already published? | They keep working, without page groups or original pages, until made again | Phase 8 |
| D6 | How is "students who have it" counted? | The signed-in app reports each finished download. Say so on the Privacy page | Phase 7 |
| D7 | Push notifications? | Not now | None |

## 3. Foundations

### 3.1 Contract changes

All are optional fields, within version 1.x. Schemas use `additionalProperties: false`, so each needs a schema edit, an example, a
[contracts/CHANGELOG.md](contracts/CHANGELOG.md) entry and a passing `python tools/validate_contracts.py`.

| Schema or API | Add | Phase |
|---|---|---|
| `class-index`, registry `PUT` class and chapter | `section`; `textbooks[{id, title, chapters[{number, title}]}]`; per chapter `textbookId`, `number`, `announce` | 7 |
| `studio-api.yaml` | Section and textbooks on classes; textbook chapter on chapters; publish targets; `POST /v1/me/downloads` | 7 |
| `content` | `pages[{n, label, title, mode: explain\|short\|skip, reason?, image?}]`; `paragraphs[].page`; picture captions | 8 |
| `draft`, `pipeline.yaml` | The same pages; flag kind `page_check`; "rewrite one page" call | 8 |
| `content`, `study`, `glossary`, `mindmap`, `qa` | English beside the class language: `sentences[].sourceSimple` and an optional `english` block | 9 |
| `tutor` | Optional `answerLanguage` | 9 |

### 3.2 Not breaking phones that already have the app

1. **Put page pictures in `media/`** (`media/page-001.jpg`). Installed apps accept that path already. A new folder or a new JSON file name
   would make them refuse the whole pack as "unsafe path" ([install.ts](services/learner/src/sync/install.ts)).
2. New fields go **inside existing files**; the app ignores fields it does not know.
3. Release order: contracts → registry → studio and pipeline → student app.
4. Keep `golden-pack-v1` and `v2` as tests; add a `v3` with pages ([tools/build_golden_fixture.py](tools/build_golden_fixture.py)).

### 3.3 Studio database (`services/studio/drizzle/0009_…`)

- `studio_classes.section` (empty for existing classes, which then show as their own class).
- `studio_textbooks` (class, id, title, chapter list).
- `studio_chapters`: `textbookId`, `number`, `linkedFrom` (a copy published to a second class).
- `studio_downloads` (class, chapter, user, version, time). Delete these rows with the chapter or class.

### 3.4 Phone database (Dexie version 3, keeping existing data)

- `progress`: paragraphs seen, finished steps, quiz place, card place, time listened.
- New `questions` table: event id, chapter, paragraph, text, status. Replies carry the same id, so no server change is needed to join them.
- New `conversations` table per chapter.
- Profile: chapter language, last opened screen.

### 3.5 Restricted material

Today the app simply hides sharing. Build this before any restricted page picture is published:

1. The studio gives a signed-in **class member** a short-lived download token, signed with a secret it shares with the registry.
2. The registry asks for that token for files of a pack whose manifest says `redistributable: false`, and caches them as private.
3. The app sends the token while downloading. Downloaded chapters still open offline.

Older app versions cannot download restricted chapters after this. That is intended. This protects files from strangers; it does **not** give
permission to use a book (D1).

## 4. Screen by screen: what to build and where

Phone addresses are for `mockups/index.html#…`. Phone screen code is in `mockups/js/`, styles in `mockups/css/app.css`.
Real paths are under `services/learner/src/`.

### 4.1 Student app

| Screen | Mockup address | Mockup code | Real files | New route | Phase |
|---|---|---|---|---|---|
| Home: my classes, continue, review | `home`, `home~cardmenu`, `home~join` | `screens-library.js` | `routes/Home.tsx` | `#/` | 7 |
| Class: subjects | `class:c6` | `screens-library.js` | new `routes/Class.tsx` | `#/class/:grade-section` | 7 |
| Subject: textbooks | `subject:c6.sci` | `screens-library.js` | new `routes/Subject.tsx` | `#/subject/:classCode` | 7 |
| Textbook: chapters | `book:curiosity` | `screens-library.js` | new `routes/Textbook.tsx` | `#/book/:classCode/:textbookId` | 7 |
| Learn: your path | `learn`, `learn~about` | `screens-chapter.js` | `routes/Chapter.tsx`, new `components/ChapterPath.tsx` | `#/chapter/:id/learn` | 2 |
| Read | `read`, `read~aa`, `read~word:chlorophyll`, `read~report` | `screens-chapter.js` | `components/Reader.tsx` | keep | 3 |
| Player | `player` | `screens-chapter.js` | `audio/AudioProvider.tsx`, new `MiniPlayer`, `FullPlayer` | `…/player` | 3 |
| Read grouped by page | `read` | `screens-chapter.js` | `components/Reader.tsx` | keep | 8 |
| Original page, all pages | `original:4`, `original:4~pages` | `screens-original.js` | new `components/OriginalPages.tsx` | `…/original?page=4` | 8 |
| Flashcards | `cards` | `screens-practice.js` | `components/study/Cards.tsx`, new `PracticeFrame` | keep | 4 |
| Quiz | `quiz` | `screens-practice.js` | `components/study/Quiz.tsx` | keep | 4 |
| Daily review | `review` | `screens-practice.js` | `routes/Review.tsx` | keep | 4 |
| Mind map | `map`, `map~topic:c3-1`, `map~mapmenu` | `screens-practice.js` | `components/study/MapPage.tsx`, `MindCanvas.tsx` | keep | 6 |
| Words, summary, Listen mode | `words`, `summary`, `listen` | `screens-chapter.js` | existing glossary, summary and voice tools | keep | 6 |
| Ask: tutor | `ask`, `ask~styles`, `ask~consent:1` | `screens-ask.js` | `components/Ask.tsx`, `tutor/` | keep | 5 |
| Ask: my teacher | `teacher`, `teacher~attach`, `teacher~msg:t1.r` | `screens-chat.js` | new `components/TeacherChat.tsx`, `state/replies.ts`, `sync/outbox.ts` | `…/teacher` | 5 |
| Chapter language | `read~language` | `screens-chapter.js`, `data-en.js` | new `LanguagePicker`, `state/chapter.tsx` | setting | 9 |
| Progress, settings | `progress`, `settings` | `screens-ask.js` | `routes/Progress.tsx`, `routes/Settings.tsx` | keep | 10 |

Old links keep working: `…/study` opens Learn. Add routes in [state/router.ts](services/learner/src/state/router.ts) with tests in
`tests/router-layout.test.ts`.

**Carry over from the mockup:** touch targets at least 48; main button 52, at the bottom; body text 18, nothing under 13; page edge 16;
motion 240 ms in, 160 ms out; bottom tabs Learn / Read / Ask; one panel at a time, closed by Back.

### 4.2 Teacher website

Mockup addresses are for `mockups/teacher.html#…`; code is `mockups/js/teacher.js`, the added styles `mockups/css/teacher.css`
(move what is needed into the studio's stylesheets). Real paths are under `services/studio/src/`.

| Addition | Mockup address | Real files | Phase |
|---|---|---|---|
| Section and Textbook on New class | `newclass` | `app/page.tsx` (NewClassDialog), `lib/service/classes.ts`, `db/schema.ts` | 7 |
| Board \| Textbook switch | `class`, `class.book` | `app/classes/[classCode]/page.tsx` | 7 |
| "Chapter of the textbook" on Add chapter | `class.add` | same file (AddChapterDialog), `lib/service/chapters.ts` | 7 |
| Publish to more classes, tell students, delivery count | `chapter.pages`, `published` | `lib/service/publish.ts`, `components/Workspace.tsx`, `…/published/page.tsx` | 7 |
| Page-explaining stage while making | `chapter.pages` | `components/PipelineView.tsx` (5 → 6 stages, and `pipeline.css`) | 8 |
| **Pages** tab: book page beside student content, Explain/Short/Skip | `chapter.pages` | new `components/tabs/Pages.tsx`, `Workspace.tsx` (`TABS`) | 8 |
| Page numbers and **Original** on text, glossary, quiz, cards, preview | `chapter.text`, `chapter.quiz`, `viewer.8` | `components/ReviewTable.tsx`, `components/tabs/*`, `SourceViewer.tsx`, `Preview.tsx` | 8 |
| Page checks block Approve | `chapter.pages` | `lib/service/draft-rules.ts` (`BLOCKING`) | 8 |
| List \| Chat on questions, page per question | `insights` | `app/classes/[classCode]/insights/page.tsx` | 5 (page number: 8) |

All new wording goes in `i18n/en.json`.

## 5. Phases

Each phase ends with something you can try on your phone. The order differs from UI §11 in one place: chapter languages come **after** page by
page, because page explanations are written in English first, which gives the English text the language switch needs.

### Phase 0: starting line
- Run every check in section 6 and record what passes. The full set has not been run since the Android and delete changes.
- Commit the plan and mockups (when you say so), so every later step can refer to them.

### Side trial: page explanations (start early, it is the riskiest part)
- A script, not yet part of the product: one real chapter, one model call per page, giving title, Explain/Short/Skip, explanation and picture
  captions.
- A teacher reads it beside the book. **Go on to phase 8 only if they would publish it with small edits.**
- Needs a real model key and counts against its quota. You had put the Gemini test off until the plan is built, so say when to run it.

### Phase 1: fix what is broken (UI §2.2)

| Bugs | Where | Fix |
|---|---|---|
| B1, B2, B3 | `routes/Home.tsx`, `routes/Settings.tsx`, `components/study/mapExport.ts` | One `saveFile()` using Capacitor Filesystem and Share; report success only after it worked |
| B4, B5 | `AndroidManifest.xml`, `components/voice.ts`, `components/study/Voice.tsx` | Speech-input and text-to-speech plugins; ask for the microphone; hide the button where unavailable |
| B6, B7 | theme and map styles | System bar style; bottom safe area |
| B9, B11, B13, B14, B16, B17 | `Home.tsx`, `Ask.tsx`, `sync/outbox.ts`, `Reader.tsx` | As UI §2.2 |
| B18, B19, B20 | pipeline prompts and `verify`, studio `approvalBlockers` | No inside codes; warn on a missing equation; block sample text |
| B22 | `styles/app.css` | Clear selected tab in high contrast |

B8, B10, B12, B15 and B21 are solved by the new screens in phases 2 to 5.
**Done when:** each fix is repeated on your phone, and each logic fix has a test.

### Phase 2: navigation
- `Learn / Read / Ask` bottom tabs, `ChapterBar`, `ChapterPath`, `Sheet` (from `Dialog.tsx`), `SourcePeek`, the empty `PracticeFrame`.
- Every feature of today stays reachable (UI §4.2 table). Sample tools go into one closed row. Back closes a panel first (B8).
- Dexie version 3.
- **Done when:** each row of UI §4.2 is reachable and Back works from each; "continue where I was" works from the card and from Learn.

### Phase 3: read and listen
- Quiet reader, tapped-sentence bar, Aa panel, mini and full player, end-of-chapter step (UI §6.3, §6.4).
- **Done when:** first line of text is in the top quarter at 360 × 800; audio keeps playing across Learn and Read.

### Phase 4: practice
- `PracticeFrame` for cards, quiz and review: progress, previous and next, saved place, end screen, "look at this part" in a panel (UI §7).
- Cards: two buttons (Again, Good); four in Settings. `lib/srs.ts` keeps scheduling.
- **Done when:** a quiz can be left and continued; missed items can be practised alone; an earlier question can be reopened.

### Phase 5: ask and teacher
- Tutor as a chat with saved history. My teacher full screen, as in UI §8.2: status, reply-to, attach a paragraph.
- Studio insights: **List | Chat** (UI §8.3).
- Works with today's server: one question, one reply. No photos, voice notes or teacher writing first.
- **Done when:** a question sent offline goes out on reconnect, the teacher replies, and the student opens that exact reply.

### Phase 6: mind map, words, summary, Listen mode
- UI §6.5–6.7 and §7.5. The map opens as a list on phones, with the picture view one tap away.
- **Done when:** nothing is under 13, and every map feature of today is still there.

### Phase 7: classes, textbooks and publishing
1. Contracts, then registry (`ClassBody` rejects unknown fields today).
2. Studio: migration, class and textbook forms, board switch, chapter number, publish to several classes (same language, teacher of both),
   `POST /v1/me/downloads` and the count.
3. Student app: Home, Class, Subject, Textbook; unpublished chapters shown locked; a "New" mark until opened; all usable offline from the
   stored class index.
- **Done when:** a teacher publishes a textbook chapter to two classes; a student in one finds it under subject and textbook, downloads it,
  studies it offline, and the teacher's count goes up.

### Phase 8: page by page and original pages (only after the trial passes)
1. **Pipeline:** filter decoration in `extract`; keep the first page of joined paragraphs; new `stages/pages.py` with its prompt, between
   extract and ids; a grounding check that raises `page_check`; cards and questions made from groups of pages, with a count that grows with the
   chapter (cap about 30 and 24); render page pictures into `media/`; rewrite-one-page call; update the fake model and `jobs/prepared.py`.
2. **Studio:** Pages tab and the rest of 4.2. Changing a page's mode calls the rewrite, which replaces that page's text, cards and questions on
   the server and flags other items that pointed there. The teacher may edit the English explanation of these chapters (the narrow exception
   to the "source never changes" rule).
3. **Restricted access** (3.5).
4. **Student app:** Read grouped by page, "Page 3 of 18", page grid, original-page viewer with zoom, **Explain this page**, and the same way in
   from a sentence, picture, tutor source, card or question. Pasted-text chapters have no pages and show none of this.
- **Done when:** every page of an uploaded chapter is Explain, Short or Skip; a teacher can change that and publish; offline, a student opens the
  exact original page from any part; an old app can still install a chapter that is not restricted; the download size is shown before starting.

### Phase 9: chapter languages (UI §6.8)
- Pipeline: English Simple and an English mind map; keep English study material in step with teacher edits (or flag it).
- Studio: review and edit English before publishing. Offer only languages the teacher has checked.
- Pack: English inside the existing files. Audio: the phone's voice for English until English clips are built.
- Tutor: `answerLanguage`. App: picker, English by default, progress shared between languages (same item ids).
- **Done when:** a student switches between English and Hindi offline and keeps their place and progress.

### Phase 10: progress, finish, release
- Progress and Settings screens, every empty, offline and error state, tablet layouts, light, dark and high contrast, Hindi wording.
- README and [ANDROID-APP.md](ANDROID-APP.md) brought up to date; all of UI §12, including the five-student test.

## 6. How every phase is checked

| Where | Checks |
|---|---|
| Root | `python tools/validate_contracts.py` and `python tools/validate_pack.py contracts/fixtures/golden-pack-v1 --strict` |
| Python services | `ruff`, `pytest` |
| Studio | `npx tsc --noEmit`, `npx vitest run`, `next build` |
| Student app | `npx tsc --noEmit`, `npm test`, build, Playwright (`e2e/learner.spec.ts`; extend [tools/stubs.py](tools/stubs.py) for new data) |
| End to end | `scripts/e2e.py`, extended with textbook, publish, download and, from phase 8, pages |
| Android | `npm run build`, `npx cap sync android`, `gradlew assembleDebug`, then on the real phone |
| By eye | Each screen beside its mockup address at 360 × 800 and 412 × 915 |

Studio and student app run from production builds: rebuild after changing code.

## 7. Risks

| Risk | What to do |
|---|---|
| AI explanations state something the book does not | Side trial, grounding check, teacher reviews page by page, original page always available |
| Book rights | D1 and 3.5. Never put textbook files in the public repository |
| One model call per page uses up the free quota | Existing pause and resume; make an unchanged page only once; show the teacher how far it got |
| Bigger downloads (page pictures, about 3 MB for 18 pages) | Show the size; keep pictures at preview quality |
| Phase 7 changes data that is already in use | Back up first (`scripts/backup.mjs`); all new fields optional; test the upgrade on a copy |
| App is over its size goal (deferred) | No large libraries; load new screens only when opened |

## 8. Not in this plan

Fixes for shared-phone and sign-in issues (UI §13, "Later", as you asked; **fix them before students share phones**), languages beyond English and
Hindi, push notifications, photos or voice notes in chat, student-to-student chat, and speed measurements.
