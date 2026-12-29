# Contracts changelog

All changes are additive within `1.x` (Ref 03 section 7). Consumers ignore unknown fields.

## Chapter covers, Registry API 1.6.0 and Studio API 2.24.0 (2026-12-29) (class-index.schema.json; registry.yaml, studio-api.yaml)

Additive. The new field is optional. Release order: contracts, registry, studio, learner app.

- Class index chapters and the registry's assign body gain `cover` ("science/atom/1": set, drawing, shade). The studio picks it at random from the subject's set when a chapter gets its first file, and sends the same one to every class the chapter goes to. A learner app works one out from the chapter id when it is absent.
- Studio `ChapterProject` gains `cover`.

## More languages for a chapter, Registry API 1.5.0, Pipeline API 1.10.0, Studio API 2.23.0 and Tutor Gateway API 1.4.0 (2026-12-27) (new lang.schema.json; draft, lesson and class-index schemas; registry.yaml, pipeline.yaml, studio-api.yaml)

Additive. Every new field is optional. Release order: contracts, registry, studio and pipeline, tutor gateway, learner app.

- New pack files **`media/lang.<code>.json`** (lang.schema.json): the chapter's text in one more language, with the same ids. **`media/lesson.<code>.json`** with clips `audio/lesson.<code>.tNN.lNN.opus`: the audio lesson in that language. Only languages the teacher approved are written.
- draft.json `translations`: per language the translated lines, what each was made from, lines to check and the approval.
- lesson.schema.json `language` may be any language code, not only `en`.
- Class index chapters gain `languages`: each language besides English with the chapter's title in it, and whether its audio lesson is there. The registry fills it when a chapter is assigned.
- Pipeline `POST /v1/drafts/{draftId}/translations/{language}`; draft jobs take `languages`; `POST /v1/speech` takes `language`.
- Studio `POST` and `DELETE .../draft/translations/{language}`, `POST .../draft/translations/{language}/approve`; `.../draft/generate` takes `languages`; `.../draft/lesson/speech` takes `language`.
- Tutor `answerLanguage` may name an added language: the gateway then answers from that version's `media/lang.<code>.json`, and in the class language when the pack has none.
- `tools/validate_pack.py` checks that a language file has the same ids as the chapter, and checks each lesson's clips separately.

## Account emails, Studio API 2.22.0 (2026-12-26) (studio-api.yaml)

Additive. Release order: contracts, then studio.

- A new account gets a welcome email with a link to choose a password (7 days). `POST /v1/users` and `POST .../members` answer `invited: true` when it is being sent. The temporary password is still returned.
- People who sign up themselves get a welcome email, and a password change is confirmed by email. Made-up addresses (`.example`, `.local`, `.test`, `.invalid`) are never sent to.

## An admin can delete an account, Studio API 2.21.0 (2026-12-26) (studio-api.yaml)

Additive. Release order: contracts, then studio.

- `DELETE /v1/users/{id}` with `confirmEmail` (that person's address): removes the account and what names it, as `DELETE /v1/me` does. Admins only. 409 for your own account and for the only teacher of a class.

## Audio lessons, Voice home and the voice tutor, Pipeline API 1.9.0, Studio API 2.20.0 and Tutor Gateway API 1.3.0 (2026-12-25) (new lesson.schema.json; class-index, draft and tutor schemas; pipeline.yaml, studio-api.yaml, tutor-gateway.yaml)

Additive. Every new field is optional. Release order: contracts, registry, studio and pipeline, tutor gateway, learner app.

- New pack file **`media/lesson.json`** (lesson.schema.json) with its clips `audio/lesson.tNN.lNN.opus`: the chapter as a talk between a teacher and a student, in English. It is under `media/` because installed apps refuse a pack that lists a file name they do not know. Written only when the teacher approved the lesson.
- Class index `chapters[].audioLesson`: true when the published pack has an audio lesson. The voice screens of the app play these chapters; every other chapter says "Coming soon" there. Chapters published before this need publishing again to get it.
- draft.json `lesson`: the lesson being worked on, with things for the teacher to check, ideas left out, `stale` and `approvedBy`.
- Pipeline `POST /v1/drafts/{draftId}/lesson` (plan, then one part at a time) and `POST /v1/speech` (the recording of one line). Studio `POST .../draft/lesson`, `.../draft/lesson/approve` and `.../draft/lesson/speech`.
- `home: standard | voice` on `Me`, on students in the member list, on `POST .../members`, and `PATCH /v1/classes/{classCode}/members/{userId}`. It says something about a child's health: **it must never appear in the class index, in logs or in anything sent to an AI service.**
- Tutor `POST /v1/tutor/intent` tells a question, a message to the teacher, "any replies?" and leaving apart.
- Fixture `golden-pack-v5` (golden-pack-v4 with a lesson). `tools/validate_pack.py` checks the lesson's ids, paragraphs and files.
- Activity log actions `lesson_approved` and `member_updated`.

## Studio API 2.19.0 (2026-12-25), students counted once per class (studio-api.yaml)

Additive. `GET /v1/classes` and `GET /v1/overview` counts gain `sectionStudents`: the distinct students across the listed classes of the same grade and section, and `planned`: every chapter of the class's textbooks plus the added chapters on no textbook's list.

## English as a chapter language, Pipeline API 1.8.0, Studio API 2.18.0 and Tutor Gateway API 1.2.0 (2026-12-23) (common, content, study, glossary, mindmap, qa, draft and tutor schemas; pipeline.yaml, studio-api.yaml, tutor-gateway.yaml)

Additive. Every new field is optional. Release order: contracts, registry, studio and pipeline, tutor gateway, learner app.

- content.json: `sentences[].sourceSimple` and `english{pages?, figures?, equations?}`. study.json, glossary.json, mindmap.json and qa.json: an `english` block matched by id. All of them are written only when the teacher has checked the English of the whole chapter; `content.english` (even empty) says so.
- draft.json `english` now also holds `sentences`, `mindmap`, `pages`, `figures`, `equations`, `stale` and `checked`. The item shapes moved to common.schema.json (`English*`).
- Tutor `AskRequest.answerLanguage`. **Deploy the gateway before the app:** an older gateway refuses the unknown field.
- Studio `POST .../chapters/{chapterId}/draft/english`; pipeline `POST /v1/drafts/{draftId}/english`.
- Fixture `golden-pack-v4` (golden-pack-v3 with checked English). `tools/validate_pack.py` checks that the English is complete and matches by id.

## Content pages, Registry API 1.4.0, Studio API 2.17.0 and pipeline "pages" stage (2026-12-23), page by page and original pages (content.schema.json, draft.schema.json, registry.yaml, studio-api.yaml, pipeline.yaml)

Additive for chapters that are not restricted. Every new field is optional. Release order: contracts, registry, studio and pipeline, learner app.

- content.json: `pages[{n, label, title, mode: explain|short|skip, reason?, image?}]` and `paragraphs[].page`. Page pictures are `media/page-NNN.jpg`, so installed apps accept them. Pasted text has no pages.
- A draft flag kind `page_check` (blocks Approve until resolved).
- Registry: **files of a pack with `license.redistributable: false` now need a download token** (401 without it); `manifest.json` stays public. Older app versions cannot download such chapters. That is intended.
- Studio `POST /v1/me/download-token`; `POST .../chapters/{chapterId}/draft/pages/{page}` (Explain, Short or Skip); `GET .../page-pictures/{draftId}/{page}`. New setting `DOWNLOAD_TOKEN_SECRET` for studio and registry.
- Pipeline: job stage `pages`; `POST /v1/drafts/{draftId}/pages/{page}/rewrite`; `GET /v1/drafts/{draftId}/pages/{page}/picture`.
- Fixture `golden-pack-v3` (the sample chapter with three pages). `tools/validate_pack.py` checks page numbers and page pictures.

## Class index, Registry API 1.3.0 and Studio API 2.16.0 (2026-12-23), textbooks, sections and publishing to several classes (class-index.schema.json, registry.yaml, studio-api.yaml)

Additive. Every new field is optional; apps that do not know them ignore them. Release order: contracts, registry, studio, learner app.

- Class index: `section`, `textbooks[{id, title, chapters[{number, title}]}]`, and per chapter `textbookId`, `number`, `announce`.
- Registry `PUT /v1/classes/{classCode}` takes `section` and `textbooks`; the chapter `PUT` takes `textbookId`, `number` (both kept when left out) and `announce`.
- Registry `POST /v1/classes/{classCode}/packs?renumber=true` stores a pack under that class's next version number (the same contentHash returns the version it already has).
- Studio `POST /v1/classes` takes `section` and `textbook`; `GET|POST /v1/classes/{classCode}/textbooks`, `PUT|DELETE .../textbooks/{textbookId}`; `POST .../chapters` takes `textbook`.
- Studio `GET .../publish` lists the other classes a chapter can go to; `POST .../publish` takes `alsoTo` and `announce` and answers with `also` and `failed`. Chapters carry `textbook`, `linkedFrom` and `delivery`.
- Studio `POST /v1/me/downloads` (students too): the learner app reports a finished download.
- Activity log actions `textbook_saved` and `textbook_deleted`.

## Studio API 2.15.0 (2026-12-21), "Continue with Google / Microsoft" for students in the learner app (studio-api.yaml)

Additive.

- `GET /v1/auth/oauth/{provider}/start` takes `client=app` and `return=<address>`. The browser is sent back to that address (only the app scheme `app.elearn.learner://` or a learner address the studio already trusts; anything else is a 422) with `?provider=...&code=...`, or `?provider=...&error=...` (`provider_off`, `cancelled`, `failed`, `link_first`, `disabled`, `staff`, `no_account`).
- `POST /v1/auth/oauth/exchange`: the app swaps that one-time code (works once, two minutes) for its session, in the shape of `POST /v1/auth/login` for the app. The session itself is never put in an address.
- Only students sign in this way and nobody makes an account this way: the teacher adds the student first. An existing student is matched by email only when the provider vouches for it (Gmail, Google Workspace, Microsoft with `xms_edov`); the teacher's temporary password then stops working.

## Studio API 2.14.0 and Registry API 1.2.0 (2026-12-21), delete a class or a chapter (studio-api.yaml, registry.yaml)

Additive.

- Studio `DELETE /v1/classes/{classCode}` and `DELETE /v1/classes/{classCode}/chapters/{chapterId}` (a teacher of the class, or an admin): remove the class or chapter with its drafts, locks and learner questions and replies. 204 on success, 409 while a chapter is being drafted or built, 503 when the registry cannot be reached (nothing is deleted then).
- Registry `DELETE /v1/classes/{classCode}` and `DELETE /v1/classes/{classCode}/chapters/{chapterId}` (admin): remove the class index or the chapter's entry, and delete the packs stored for that class (layout v2). Layout v1 packs are shared by chapterId and stay. Learners who already installed a chapter keep their copy.
- Activity log actions `class_deleted` and `chapter_deleted`.

## Studio API 2.13.0 (2026-12-16), Glossary Commons and more in Class Insights (studio-api.yaml)

Additive.

- `GET /v1/commons`, `POST /v1/commons/terms`, `DELETE /v1/commons/terms/{id}`, `PUT` and `DELETE /v1/commons/terms/{id}/save`, `PUT /v1/commons/terms/{id}/verified`: locked glossary terms shared between the staff of one studio. New tables `studio_commons_terms` and `studio_commons_saves`, created at start-up.
- `GET /v1/classes/{classCode}/insights` takes `?days=7|14|30|90` and adds `previousActiveLearners`, `students`, `windowDays`, `daily`, `progress`, and per quiz item `mostChosenWrongShare` and `choices`. The privacy floor applies to `progress` and `choices`.
- `POST .../draft/quick-edit` takes two more kinds: `flashcard_add` and `glossary_add`.

## Studio API 2.12.0 and Pipeline API 1.7.0 (2026-12-15), English versions of the study material (draft.schema.json)

Additive.

- Draft: optional `english` object with English versions of the summary, flashcards, quiz, Q&A, worked examples, comparison tables and glossary definitions, matched to the items by id. Made by the pipeline after the class-language material (two extra model calls per draft; `ENGLISH_STUDY=0` turns it off) and used only by the studio's English switch.
- It is never part of a published pack, and a teacher's later edits to the class-language text are not reflected in it. Drafts made earlier simply have no `english`.

## Studio API 2.11.0, Pipeline API 1.6.0, Registry API 1.1.0 and Tutor gateway API 1.1.0 (2026-12-15), metrics for operations (all four API files)

Additive.

- `GET /v1/metrics` on the studio, pipeline, registry and tutor gateway: Prometheus text with request counts and timings by method, route template and status, plus a few totals (chapters, drafts, packs, AI requests today). No names, emails or ids appear in it. It is for the machine's own monitoring and is not published through the reverse proxy (`deploy/README.md`).

## Studio API 2.10.0 (2026-12-15), second reviewer removed (studio-api.yaml, draft and manifest schemas)

Removal. The optional second-reviewer step is gone.

- Removed `POST /v1/classes/{classCode}/chapters/{chapterId}/second-review`, `review.secondReviewer` (draft and manifest) and the activity log action `second_review`.
- Packs published earlier may still carry `review.secondReviewer` in their manifest; nothing reads it. A draft approved earlier loses the field when the studio reads it.
- The `reviewer` class role stays: it reads a class but cannot change it.

## Studio API 2.9.0 (2026-12-15), delete my account and class list download (studio-api.yaml)

Additive.

- `DELETE /v1/me`: a person deletes their own account (password, or `confirmEmail` for Google or Microsoft only accounts). Their name on the activity log becomes "Deleted account"; learner activity stays as anonymous history.
- `GET /v1/classes/{classCode}/members?format=csv`: the class list as a spreadsheet, for teachers.
- Activity log actions `account_deleted` and `roster_exported`.

## Studio API 2.8.0 and Pipeline API 1.5.0 (2026-12-13), textbook figures (studio-api.yaml, pipeline.yaml)

Additive.

- Pipeline `GET /v1/drafts/{draftId}/figures/{figureId}` and studio `GET /v1/classes/{classCode}/chapters/{chapterId}/figures/{draftId}/{figureId}`: the picture of a figure, so the teacher sees it beside its caption.

## Studio API 2.7.0 (2026-12-13), chapter numbers (studio-api.yaml)

Additive.

- `ChapterProject.number`: the chapter's position in its class, in the order chapters were added. Sent by the chapter list only.

## Studio API 2.6.0 (2026-12-12), public pages and contact form (studio-api.yaml)

Additive.

- `POST /v1/public/contact`, `GET /v1/inquiries`, `PATCH|DELETE /v1/inquiries/{id}` (admins), `Overview.newMessages`.
- `brand.json`: new `badge` ("AI") beside the name; the tagline is now "The AI Classroom Platform".

## Studio API 2.5.0 (2026-12-12), sign-up and Google or Microsoft sign-in (studio-api.yaml)

Additive.

- `POST /v1/auth/register`: teachers and reviewers make their own account; `User.approved` stays false until an admin sets it.
- `/v1/auth/oauth/{provider}/start|callback|pending` and `DELETE /v1/me/identities/{provider}`.
- `AuthConfig.selfSignup`, `AuthConfig.providers`, `Me.approved|hasPassword|providers`, `Overview.pendingAccounts`.

## Studio API 2.4.0 (2026-12-12), uploaded files and their pages (studio-api.yaml)

Additive.

- `GET .../chapters/{chapterId}/sources`: the uploaded files. `.../sources/{sourceId}/pages/{page}` and `.../layout`: one page's picture and blocks.
- `Overview.newStudents`; `GET /v1/health?services=1` also reports the pipeline and registry.
- Upgrade the pipeline (1.4.0) first: the new routes call it.

## Pipeline API 1.4.0 (2026-12-12), page previews (pipeline.yaml)

Additive.

- `GET /v1/sources/{sourceId}`, `.../pages/{page}` (picture) and `.../pages/{page}/layout` (text blocks and pictures found).

## Studio API 2.3.0 (2026-12-12), restart a chapter (studio-api.yaml)

Additive.

- `POST /v1/classes/{classCode}/chapters/{chapterId}/restart`: back to `sources_added`, keeping the sources. The next draft is a new pipeline job.

## Studio API 2.2.0 (2026-12-12), studio overview (studio-api.yaml)

Additive.

- `GET /v1/overview`: the person's classes, chapters, waiting questions and recent activity in one call.
- `Class.counts` gains `drafting`, `review` and `failed`.

## Pipeline API 1.3.0 (2026-12-12), class code on draft jobs (pipeline.yaml)

Additive.

- `DraftJobRequest` takes an optional `classCode`, used only to pick a prepared test draft.
- Upgrade the pipeline before the studio: an older pipeline rejects unknown request fields.

## Pipeline API 1.2.0 (2026-12-12), the teacher's chapter title (pipeline.yaml)

Additive.

- `DraftJobRequest` takes an optional `title` (up to 200 characters). It becomes `content.title`, so students see the
  name the teacher gave the chapter instead of the first heading of the uploaded file.
- Upgrade the pipeline before the studio: an older pipeline rejects unknown request fields.

## 2.1.0 (2026-12-12), class counts and a paged activity log (studio-api.yaml)

Additive.

- `GET /v1/classes`: each `Class` gains `counts` `{students, staff, chapters, published}`.
- `GET /v1/audit` and `GET /v1/classes/{classCode}/audit` take `offset`, and JSON answers carry `X-Total-Count`.

## 2.0.0 (2026-12-11), sign-in with email and password only (studio-api.yaml)

**Breaking for studio clients.** Everyone, teachers and students, signs in with an email address and a password.

- Removed: the shared `STUDIO_TOKEN`, passkeys, passphrases, invite codes, personal API tokens and the
  `POST .../second-review` typed-name path. Routes gone: `/v1/auth/invites/redeem`, `/v1/auth/passphrase`,
  `/v1/auth/passkey/options`, `/v1/auth/passkey`, `/v1/me/passphrase`, `/v1/me/passkeys`, `/v1/me/tokens`, `/v1/invites`.
- New routes: `POST /v1/auth/login` (the web client gets the `alp_studio_session` cookie; other clients get a `token` for
  `Authorization: Bearer`), `POST /v1/auth/forgot` (always `202`, never says whether the account exists),
  `POST /v1/auth/reset` (single-use token from the email, valid `PASSWORD_RESET_MINUTES`; signs out every device),
  `PUT /v1/me/password`, `GET /v1/me/classes`, `POST /v1/users/{id}/password` (admin: temporary password or reset email).
- `User` gains `email` and `mustChangePassword`; `Role` and `ClassRole` gain `student`. While `mustChangePassword` is true
  only `/v1/me`, `/v1/me/password` and `/v1/auth/logout` answer; everything else is `403` with `passwordChangeRequired: true`.
- `POST /v1/classes/{classCode}/members` takes `{email, role, name?, password?}` and creates a student account when the email
  is new; the answer is `{member, temporaryPassword?}`.
- `approve`: the body is `{}` and `approvedBy` is always the signed-in person; a typed `secondReviewer` is refused (`422`).
- Learners no longer join with a class code: they sign in and get their classes from `GET /v1/me/classes`. Old
  `#/join?code=` links open the sign-in screen.

## 1.2.0 (2026-12-10), teacher power: mind-map editor, Insights v2, class page (plan Phase 3)

- **event.schema.json `quiz_attempted.payload.tutorUsedFirst`** (optional boolean): the learner asked the tutor in this
  chapter after the question was shown and before answering. Additive, but `payload` has `additionalProperties: false`, so
  **deploy the studio before the learner**; an older studio rejects these events (the learner drops rejected events, it does
  not retry them).
- **pipeline.yaml** (version 1.1.0): `POST /v1/mindmap/branch` (a proposed replacement for one mind-map branch or card),
  `POST /v1/suggest/reply` (a draft reply to a learner question) and `POST /v1/suggest/note` (a draft misconception note
  for a wrong quiz option). All three are synchronous, grounded in the paragraphs sent, cite paragraph ids, and store nothing.
- **studio-api.yaml** (version 1.2.0):
  - `Insights` gains `minGroup`, `hiddenBelowFloor`, `needHelp` (groups of learners stuck on a quiz item or card, counts only),
    per-quiz `chapterId`, `learners`, `tutorFirstRate` and `item` (question and options from the latest draft), per-sentence
    `chapterId`, `learners` and `text`, and per-question `chapterId`, `paragraphIds` and `replyText`. **Behaviour change:**
    quizzes, flagged sentences and groups backed by fewer than `INSIGHTS_MIN_GROUP` (default 5) distinct learners are no
    longer listed; quizzes are now grouped per chapter. Escalated questions are still listed one by one.
  - New routes: `POST .../chapters/{chapterId}/mindmap/branch`, `POST .../chapters/{chapterId}/suggest-note`,
    `POST /v1/classes/{classCode}/questions/{eventId}/suggest`, `POST .../chapters/{chapterId}/draft/quick-edit` (add a Q&A
    item or a misconception note as a new revision; `423` while the chapter is open in the editor) and
    `GET .../chapters/{chapterId}/draft/published` (what learners have now).
- Retention of learner events is now configurable (`EVENTS_RETENTION_DAYS`, default 180, unchanged).

## 1.1.0 (2026-12-10), teacher accounts, roles and activity log (plan 6.2)

- **studio-api.yaml** (version 1.1.0). New sign-in methods next to the shared token: the `alp_studio_session` cookie
  (HttpOnly, SameSite=Lax; writes need `X-Studio-Client: web`) and personal API tokens (`Bearer alp_...`). The shared
  `STUDIO_TOKEN` keeps working in local mode and is refused when `STUDIO_MODE=production`.
- New routes: `/v1/auth/config`, `/v1/auth/invites/redeem`, `/v1/auth/passphrase`, `/v1/auth/passkey/options`,
  `/v1/auth/passkey`, `/v1/auth/logout`, `/v1/me` (+ `/passphrase`, `/passkeys`, `/tokens`), `/v1/users`, `/v1/invites`,
  `/v1/classes/{classCode}/members`, `/v1/classes/{classCode}/audit`, `/v1/audit`, and
  `POST /v1/classes/{classCode}/chapters/{chapterId}/second-review`.
- Class routes now check membership for accounts: a non-member gets `404`, a reviewer gets `403` on changes. Behaviour with the
  shared token is unchanged.
- `approve`: with an account, `approvedBy` is the signed-in person and the body is `{}`; the second reviewer signs off later
  with their own account. With the shared token the body is unchanged.
- `Lock.holderName` and the `423` problem's `holderName`: who holds the chapter. Additive.
- Review canvas (plan 5.2): `GET /v1/classes/{classCode}/chapters/{chapterId}/draft/baselines` returns the sentence texts of
  the AI draft and of the last published draft (`Baselines`), so the studio can show a word diff and "revert to AI".
- Learner-facing public routes and all JSON schemas are unchanged.

## 1.0.3 (2026-12-10), registry layout v2 (plan 6.12)

- **registry.yaml**: new admin route `POST /v1/classes/{classCode}/packs` stores a pack under its class
  (`class-packs/{classCode}/{chapterId}/{version}`), so two classes can use the same `chapterId`. Versions count per class and
  chapter; a class moving from the old layout continues from the version its index lists. New file routes
  `GET /class-packs/{classCode}/{chapterId}/{version}/{path}` and the internal twin under `/internal/class-packs/...`.
- **class-index.schema.json `manifestUrl`**: may now point to either layout. Clients must fetch the manifest and files from the
  folder of `manifestUrl` and must not build pack paths from `chapterId` and `version`.
- `POST /v1/packs` and `/packs/...` are unchanged and still served, so packs published before this change keep working.
- Rollout: registry first, then the tutor gateway and learner (both follow `manifestUrl`), then the studio (uploads to the new route).

## 1.0.2 (2026-12-10), learning value (plan Phase 2)

- **tutor.schema.json `AskRequest.mode`**: new value `check_understanding`. The tutor asks the learner one recall question
  about the topic; when the recent turns show the learner's answer, it says whether the answer matches the chapter. Same
  grounding and citation rules as the other modes. Additive: older clients never send it. A gateway older than this change
  answers it with `422`, so deploy the gateway before the learner.
- No change to `event.schema.json`: `flashcard_reviewed` already allows the four FSRS ratings (`again`, `hard`, `good`,
  `easy`). Review schedules stay on the device and are not sent.

## 1.0.1 (2026-12-09), integrator round 1

Accepted change requests:

- **studio-api.yaml `Class`** (Studio CR-1): `Class` is now a standalone object. It was `allOf` over `CreateClass`, which has
  `additionalProperties: false`, so no object carrying `classCode` could validate.
- **studio-api.yaml `ChapterProject`** (Studio CR-2): optional `license` and `error`.
- **studio-api.yaml `POST .../draft/generate`** (Studio CR-2): optional body `{confirmRegenerate}`.
- **studio-api.yaml `GET /v1/quota`** (Studio CR-2): teacher route that proxies the pipeline quota.
- **Studio CR-3** (`NEXT_PUBLIC_*` instead of `VITE_*`) and **CR-5** (studio is one Next.js app on port 8102 with an embedded
  database): accepted as documented deviations. Paths, headers, codes and JSON shapes are unchanged.
- **Pipeline CR-2 to CR-5, Platform CR-2 to CR-6**: accepted as implementation notes (env var names, storage root directly in
  `DATA_DIR`, no disk cache in the tutor gateway, 429 returned at once, 413 on the gateway).
- **Pipeline CR-1** (figure media): accepted as is. A build looks the media up by `draft.draftId`; Studio keeps the id.

Rejected or deferred:

- **Learner CR-2** (`coreBytes` in the class index): deferred. The learner reads the small manifest to show "X to read, plus Y
  for audio".
- **Platform CR-1** (document more registry responses): documented in the registry README instead; behaviour is covered by tests.

Tooling fixes (no contract change): `tools/validate_contracts.py` builds `file://` URIs with `Path.as_uri()` so it works on Windows.
Golden fixtures are protected from line-ending conversion by `.gitattributes`; their hashes are byte-exact.

Known design limit: the registry stores packs by `chapterId` and `version` across **all** classes (Ref 02 section 6). Two classes
that use the same `chapterId` collide on publish (409). Since 2026-12-10 the studio refuses a `chapterId` already used by another
class (409 with a suggested id), so a single studio cannot hit the collision. Several studios sharing one registry still can,
until a `v2` layout adds a namespace.
