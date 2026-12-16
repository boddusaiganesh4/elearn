# eLearn: UI redesign and next-features plan

Written for: the project owner and the engineers (or AI builders) who will build the next phase.
Date: 2026-12-09, revised 2026-12-10 (added: NotebookLM-grade mind map spec in 4.5, the page and flow map in 3a, the adaptive layout
system in 3b, and research 2.11 to 2.13). Status: **plan only, nothing in this file is built.** Every claim from the web is marked with its source and a
confidence note; anything I could not confirm is marked *unverified*. Companion documents: [eLearn-Ecosystem-Plan.md](eLearn-Ecosystem-Plan.md)
(product plan), [AI-5_integrator_GUIDE.md](AI-5_integrator_GUIDE.md) (architecture, contracts, UI direction Ref 15), [README.md](README.md) (how to run).

---

## 1. Where the product stands today (from the code)

| Area | What exists | Gap that matters |
|---|---|---|
| Learner PWA (`services/learner`) | Join by class code (replaced by email and password sign-in on 2026-12-11), hash-verified install, delta updates, three reading levels, glossary popovers, audio read-along, mind map (tree + SVG), flashcards with "again/good", quiz with hints, offline tutor over `qa.json`, outbox events, consent flows, voice-only mode, English-help ladder, 3 preview tiles | Flashcards use a fixed order and two ratings (no scheduling); no "what should I do today" home; no progress or recap view; tutor quality is retrieval-only offline; mind map is read-only; no sharing between devices beyond file export; design tokens duplicated from the studio |
| Teacher studio (`services/studio`) | Classes, chapters, source upload, draft review (side-by-side editor, flags, lock with lease, revisions), approve, build, publish, insights (quiz stats, flagged sentences, escalated questions), preview as student | One shared token (no people, no roles, no audit trail; since replaced by accounts, then email and password on 2026-12-11); review is a long scroll of textareas; mind map editor is a form, not a map; insights are tables, not answers to "who needs help"; no chapter-level reorder or merge; Commons is a mock |
| Pipeline | PDF to draft to pack, quota pause and resume, content-addressed audio cache, fake/Gemini/local providers | Gemini path untested with a real key; OCR and local models untested; one worker, one job at a time; English to Indic only; equations and figures are heuristic |
| Platform | Registry (strict validation, ETag, Range), tutor gateway (grounded, rate-limited), eval scripts | Packs keyed by `chapterId` across all classes (collision risk); tutor thresholds uncalibrated; no metrics endpoint |
| Cross-cutting | 29-step real E2E, 60/32/65/7/47/27/18 tests | Never run on GitHub Actions; no real-device, screen-reader or Lighthouse run; Hindi unreviewed |

The structure is right (three panels, citation chips, offline-first, teacher-verified content). The redesign below keeps that structure
and raises the finish, the daily-use loop, and the teacher's confidence.

---

## 2. What the research says (and what it changes)

### 2.1 NotebookLM is still the reference pattern, and it moved
- NotebookLM's Studio panel now leads with tiles for Audio Overview, Video Overview, Mind Map and Reports, and lets you listen to an
  overview while reading a mind map or study guide ([Google Labs blog](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-video-overviews-studio-upgrades/)).
  Secondary 2026 coverage lists flashcards, quizzes, slide decks, infographics and data tables, and a Classroom integration
  ([teachercast](https://teachercast.net/edtech/google-notebook-lm-updates-april-2026/), [aitodo](https://aitodo.co/features/notebooklm-2026-update-explained)).
  *Confidence: medium; these are secondary sources that disagree on dates.*
- **Change for us:** keep Sources / Chat / Studio, but make the Study panel a *workbench*: outputs stay open while audio plays
  (already true), and every output is created from, and cites, teacher-verified paragraphs (our edge over NotebookLM).

### 2.2 Spaced repetition is solved and free
- FSRS (v6) is the modern open scheduler; `ts-fsrs` is the official TypeScript library, runs in the browser, and powers several
  offline-first apps ([ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs), [awesome-fsrs](https://github.com/open-spaced-repetition/awesome-fsrs)).
  *Confidence: high that the library exists and is maintained; I did not benchmark it on a low-end phone.*
- **Change for us:** replace fixed-order "again/good" with FSRS scheduling in IndexedDB, four ratings, and a daily recap that
  mixes flashcards and quiz items. This is the single biggest learning-value upgrade per line of code.

### 2.3 AI tutor evidence is mixed: design for retrieval practice, not for withholding answers
- A 2026 RCT of Socratic hints in a CS course found more time and attempts, more repeated errors, and no long-term gain
  ([ACM 3770761.3777327](https://doi.org/10.1145/3770761.3777327)). A small EEG study found an unrestricted chatbot gave larger gains than
  constrained modes. A 2026 trial found AI help raised in-the-moment performance but lowered persistence and later unaided performance.
  Question-only guardrails helped when they targeted reasoning (a K-12 science trial). The Stanford 2026 K-12 review is the best summary
  ([Stanford SCALE](https://scale.stanford.edu/sites/default/files/The%20Evidence%20Base%20on%20AI%20in%20K-12%20Report.pdf)).
  *Confidence: medium; several of these are small studies and I read summaries, not the full papers. Do not quote the Harvard "127%" figure; I could not verify it.*
- **Change for us:** keep the tutor grounded and cited (our hard rule), but (a) show the answer after a short "try first" prompt only in
  hint mode and let the learner skip it, (b) end answers with a retrieval question ("say it in your own words"), (c) log "tutor used before
  attempt" so teachers can see over-reliance, and (d) judge the tutor by unaided quiz performance, not by satisfaction.

### 2.4 Accessibility targets are concrete
- WCAG 2.2 AA adds Focus Not Obscured (2.4.11), Dragging Movements (2.5.7) and Accessible Authentication (3.3.8), and, from my own knowledge,
  Target Size (Minimum) 24x24 CSS px (2.5.8) ([W3C: What's new in 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)).
  Our learner already uses 44 px targets; the **studio uses 36 px and 28 px "small" buttons** and has drag-free UI, so the studio needs a pass.
- Any visual mind-map editor must have keyboard operation and a non-drag alternative (2.5.7). React Flow exposes focusable nodes and edges
  and keyboard handling out of the box ([React Flow accessibility](https://reactflow.dev/learn/advanced-use/accessibility)), but its own docs
  invite feedback, so plan a screen-reader test rather than assume. *I could not confirm its licence from the results; check it before adopting.*
- "Bionic reading" shows no reliable speed or comprehension benefit in the studies I found, and weak evidence for dyslexia
  ([The Conversation](https://theconversation.com/can-bionic-reading-make-you-a-speed-reader-not-so-fast-183905),
  [Helperbird summary](https://www.helperbird.com/explained/bionic-reading/)). *Confidence: medium (secondary summaries).*
- **Change for us:** do **not** market bionic reading. Offer well-supported controls instead: text size, line spacing, letter and word
  spacing, line length, contrast, calm/low-motion mode, and a slow read-aloud speed. These are already partly in Settings; make them a
  first-class "Reading comfort" panel with a live preview.

### 2.5 Children's data law is moving; design for the strict reading
- Under India's DPDP Act section 9, a person under 18 is a child and processing needs verifiable parental consent; the educational-institution
  carve-out is narrow (tracking and behavioural monitoring for educational activities or safety), and the Rules' children's provisions are
  reported to apply from **13 May 2027** ([S.S. Rana](https://ssrana.in/articles/schools-coaching-centres-platforms-processing-childrens-data-are-you-compliant/),
  [Juris Eagle](https://juriseagle.com/insights/dpdp-children-data-educational-institutions),
  [Wikipedia: DPDP Rules 2025](https://en.wikipedia.org/wiki/Digital_Personal_Data_Protection_Rules,_2025)).
  *Confidence: medium-low. These are commentaries, they disagree on rule numbers, and none is the official gazette text. A qualified lawyer must confirm.*
- **Change for us:** keep the current defaults (no accounts for learners, pseudonymous 16-hex id, sharing off by default, per-question
  consent) and add: data export and delete by learner id, a
  retention setting for the studio (events are already purged on a schedule; make it visible), and a documented data map. Treat the
  teacher or school as the data fiduciary in the docs. *Decided 2026-12-15: the legal review and the consent explainer are not part of this plan.*

### 2.6 Teacher authentication: passkeys first, magic link as fallback
> **Changed 2026-12-11 (owner decision):** replaced by plain email and password for everyone, teachers and students, with an
> admin console, temporary passwords and emailed reset links (see `contracts/CHANGELOG.md` 2.0.0). The research below is kept for history.
- WebAuthn passkeys are practical to self-host with SimpleWebAuthn, and sources recommend a magic-link fallback for people without a
  passkey-capable device, binding the link to the requesting device because magic links are more phishable
  ([SuperTokens comparison](https://supertokens.com/blog/passkeys-vs-passwords-vs-magic-links),
  [MojoAuth libraries overview](https://mojoauth.com/blog/open-source-libraries-and-sdks-for-building-passwordless-auth)).
  *Confidence: medium; vendor blogs. Verify SimpleWebAuthn's current API in its own docs before building.*
- Offline-first teacher laptops often have no email access, so add a third path: **invite code issued by a school admin** that sets a
  passkey or a long passphrase. WCAG 3.3.8 means no cognitive-function test (no CAPTCHA puzzles) in login.

### 2.7 Sync: do not reach for CRDTs
- Yjs and Automerge exist for real-time co-editing, but practitioners warn they solve conflicts you may not have, and some teams moved away
  from them ([PowerSync](https://www.powersync.com/blog/why-cinapse-moved-away-from-crdts-for-sync)). Our design already avoids conflicts:
  content flows down only, student data flows up as append-only events, one teacher edits at a time via a lock.
- **Change for us:** keep that. For device-to-device sharing build the simple thing first (Web Share of the pack file, already shipped). *Decided 2026-12-15: no phone-to-phone (WebRTC) transfer.*

### 2.8 Indic AI options and licences (important for the "local fallback")
- **Bhashini** exposes translation, ASR and TTS for 22 languages through APIs; secondary sources say it is free for non-commercial use, but
  terms conflict, so read the official GitBook before relying on it ([Bhashini APIs](https://dibd-bhashini.gitbook.io/bhashini-apis/available-models-for-usage)).
- **Sarvam** offers open-weight Sarvam-M and Sarvam Translate, and Bulbul TTS for 11 languages, priced around INR 15-30 per 10,000 characters
  depending on the version; sources disagree, so use the official pricing page ([Sarvam pricing](https://docs.sarvam.ai/api-reference-docs/getting-started/pricing),
  [TechCrunch](https://techcrunch.com/2026/02/18/indian-ai-lab-sarvams-new-models-are-a-major-bet-on-the-viability-of-open-source-ai/)).
- **Licence trap:** the `facebook/mms-tts` models are CC-BY-NC-4.0, i.e. non-commercial only
  ([Hugging Face](https://huggingface.co/facebook/mms-tts/tree/main)). Our local fallback names MMS-TTS. Fine for a non-commercial
  school use, **not** for a paid product. I did not confirm IndicTrans2 or Indic Parler-TTS licences; check their model cards.
- **Change for us:** make translation, TTS and ASR **pluggable per language** (a provider table, not one global `LLM_PROVIDER`), record
  the licence of each model in the pack manifest `generator`, and refuse a "redistributable" pack if a non-commercial model produced it.

### 2.9 What teachers get from comparable systems
- Kolibri Studio lets teachers assemble channels from open resources, publish with a token, and move content by USB or peer-to-peer
  ([Kolibri docs](https://kolibri.readthedocs.io/en/latest/manage/resources.html), [Studio](https://www.mintlify.com/learningequality/studio/introduction)).
  Khan Academy's redesigned teacher dashboards are organised around the questions "Who needs help today?" and "Which students are falling
  behind?" ([Khan Academy blog](https://blog.khanacademy.org/?p=21419)). *Confidence: medium (vendor blogs).*
- **Change for us:** restructure Insights around three teacher questions, not tables (section 5.3).

### 2.10 Things I could not verify (so this plan avoids depending on them)
Current Gemini model ids and free-tier limits (sources conflict; the plan keeps ids in env vars and ships `scripts/gemini_smoke.py`);
Gemini scores on Hindi/Kannada/Tamil (I found only benchmarks without Gemini); Background Sync support on target Android versions;
low-end Android performance budgets; the official DPDP text. (React Flow and markmap are both MIT according to their READMEs and npm
listings ([xyflow](https://github.com/xyflow/xyflow), [markmap on npm](https://npmjs.com/package/markmap)); re-check at install time.)

### 2.11 How NotebookLM's mind maps actually behave
- **Where it lives:** a map is generated from the sources, saved as a note in the Studio panel, and opens into its own **full-screen view**. The
  toolbar sits **top right**: expand or collapse the whole map, download, exit ([Google help: Use Mind Maps](https://support.google.com/notebooklm/answer/16212283?hl=en),
  [9to5Google](https://9to5google.com/2025/03/27/notebooklm-mind-map/)). *Confidence: high for these points (official help page).*
- **Expand and fold:** each parent node has its own chevron; branches open to reveal sub-topics or fold to a higher-level view. Coverage disagrees on
  whether "expand all" exists in every version ([XDA](https://www.xda-developers.com/notebooklm-mind-map-scattered-research-made-sense/),
  [MakeUseOf](https://www.makeuseof.com/notebooklms-mind-map-tool-powerful-tips/), [tenorshare guide](https://www.tenorshare.ai/ai-tips/notebooklm-mind-map.html)).
- **Node to chat:** selecting a node sends a question about that topic to the chat, and the answer comes back **with citations**. This is the single most
  useful behaviour, and our learner app already has the grounding to do it offline.
- **Zoom and pan:** the map can be zoomed and dragged around. It is **read-only**: no rename, no move; to change it you regenerate (most sources agree; one disagrees).
- **Export:** download as an image (the official page says "Download"; a vendor says PNG; I did not test it).
- **Phone:** Google's help page says the **mobile app does not support mind maps** at the time of writing. That is a gap we can fill: our learners are on phones.
- *Not confirmed by any text source:* the exact layout (coverage screenshots show a left-to-right tree with rounded nodes and curved connectors), animation
  timings and easing. I describe what we should build in 4.5 rather than claim to copy theirs.

### 2.12 How production apps keep collapsing trees smooth
- The classic pattern: compute target positions with a tree layout (d3-hierarchy), then **animate only transforms**: children grow out of the parent's
  old position on expand and shrink into the parent's new position on collapse. Hide folded children by moving `children` aside rather than deleting them,
  and interpolate positions with a timer instead of re-rendering layout ([d3 hierarchy interaction notes](https://syntagmatic.github.io/d3-power-tools/skills/hierarchy-interaction/SKILL.md),
  [React Flow expand/collapse example](https://v11.reactflow.dev/examples/layout/expand-collapse), which itself uses d3-hierarchy).
- **Protect the mental map:** when a branch opens, the rest of the map should move as little as possible, and the node you clicked should stay where it was
  ([yWorks on collapsing subtrees](https://www.yworks.com/pages/collapsing-subtrees-in-diagrams)).
- Newer libraries drive expand/collapse with **springs** and add measured node sizes, focus mode, semantic zoom and lazy children for big trees
  ([ApexTree 2.0](https://apexcharts.com/blog/apextree-2-0-0-release/), [ApexTree motion docs](https://apexcharts.com/apextree/docs/motion/)).
- SVG/DOM rendering slows down on very large diagrams; canvas scales further ([yFiles large-graph guide](https://docs.yworks.com/yfiles-html/dguide/large_graph_performance/)).
  Chapter maps are small (tens of nodes, rarely over 150), so SVG is fine, but **measure on a low-end phone**. I found no benchmark comparing React Flow, markmap and d3.
- Touch: set `touch-action` on the map surface **before** the gesture starts and handle two-pointer pinch with Pointer Events; `preventDefault` alone does not stop
  browser pinch-zoom ([MDN pinch zoom](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Pinch_zoom_gestures), [MDN touch-action](https://developer.mozilla.org/Web/CSS/touch-action)).
- Accessibility: the WAI-ARIA tree pattern (`tree`, `treeitem`, `aria-expanded` on parents only, roving tabindex, arrow keys) is the accessible equivalent of a map
  ([W3C APG Tree View](https://w3.org/WAI/ARIA/apg/patterns/treeview)). Our learner tree view already follows it.

### 2.13 How production apps handle pages, tabs and window sizes
- **Adaptive, not just responsive.** Android/Material define width classes: compact under 600, medium 600 to 839, expanded 840 and up, with newer large and
  extra-large classes for desktops ([Android window size classes](https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes)). Three
  **canonical layouts** cover most apps: *list-detail*, *supporting pane* (primary about two-thirds, supporting content moves into a bottom sheet on compact)
  and *feed* ([Android canonical layouts](https://developer.android.com/develop/ui/compose/layouts/adaptive/canonical-layouts)). Above about 1200 the guidance
  is a persistent navigation (rail or drawer) ([SAP Fiori on M3](https://www.sap.com/design-system/fiori-design-android/v26-4/foundations/adaptive-layout/window-size-classes)).
  *I could not confirm the exact large and extra-large thresholds; treat 1200 and 1600 as working values.*
- **Two levels of responsiveness.** Media queries (or size classes) for the page frame; **container queries** for components so a card adapts to its pane,
  not the window ([LogRocket 2026](https://blog.logrocket.com/container-queries-2026/), [web.dev pattern](https://web.dev/patterns/layout/container-query-card)).
  Secondary sources disagree on browser support details; check caniuse before relying on height queries.
- **Resizable panes** like VS Code or Linear use a library that handles min/max, collapse, persistence and keyboard (the WAI-ARIA window splitter), e.g.
  `react-resizable-panels`; collapse panes in a priority order as the window narrows ([resizable layout write-up](https://www.techinterview.org/post/3233475299/build-resizable-panels-layout-vscode-linear/?format=md),
  [Dialpad Dialtone](https://dialtone.dialpad.com/deploy-previews/pr-1331/components/resizable.html)).
- **Phones:** use `svh`/`dvh` instead of `100vh`, pad with `env(safe-area-inset-*)`, and handle the on-screen keyboard (it does not change viewport units by
  default; `interactive-widget=resizes-content` or the VirtualKeyboard / VisualViewport APIs are the levers, and **behaviour differs by browser, so test on devices**)
  ([web.dev viewport units](https://web.dev/blog/viewport-units), [MDN VirtualKeyboard](https://developer.mozilla.org/en-US/docs/Web/API/VirtualKeyboard_API),
  [Chrome VirtualKeyboard](https://developer.chrome.com/docs/web-platform/virtual-keyboard)).
- **The URL is the state.** Tabs and selected items live in the URL so links, reloads and the back button work; validate parameters against an allow-list;
  *replace* history for tab switches so Back is not flooded, *push* when the user opens something
  ([deep-linking UI state](https://dev.to/notsidney/how-and-why-you-should-store-react-ui-state-in-the-url-34pi), [SAP UI5 bookmarkable tabs](https://ui5.sap.com/1.38.63/docs/guide/b8561ff6f4c34c85a91ed06d20814cd3.html)).
- **Smooth page changes:** the View Transitions API gives cross-fades and shared-element morphs between views. Same-document transitions are the SPA case;
  cross-document support is uneven across engines ([Chrome docs](https://developer.chrome.com/docs/web-platform/view-transitions), [caniuse](https://caniuse.com/cross-document-view-transitions),
  [Google AI Mode case study](https://developer.chrome.com/blog/google-ai-mode-view-transitions-case-study)). React Router has deprecated its own `viewTransition`
  prop in favour of React's `<ViewTransition>` (React 19.3+), and back/forward navigations may not animate ([React Router docs](https://unpkg.com/react-router@8.5.3/docs/how-to/view-transitions.md)).
  Treat transitions as progressive enhancement, never required for meaning, and off under reduced motion.

---

## 3. Design principles for the redesign

1. **One screen, one job.** Learner: read, ask, study. Teacher: review, approve, publish. Everything else is one tap away, never a wall of options.
2. **Calm, not gamified.** No streak guilt, leaderboards or push notifications. Progress is shown as "what you know now" (FSRS retention, mastered
   terms), with an optional gentle daily recap. Children's data rules and the persistence finding in 2.3 both argue against dark patterns.
3. **Teacher-verified is the product.** Verified, flagged and unverified states are visible everywhere (badges, citation chips, a "verified
   share" figure per chapter). A learner can always see which sentences a teacher approved.
4. **Phone first, offline always.** Design at 360 px first. Every feature declares its offline behaviour. No runtime network assets.
5. **Accessibility is a feature set, not a checklist.** Reading comfort panel, tree-first mind map, captions for audio, keyboard everywhere,
   screen-reader checks by hand.
6. **Own the design tokens.** One shared token file (colour, type, spacing, elevation, motion) consumed by both apps; no third-party fonts or icons at runtime (already true).
7. **Honest uncertainty.** AI-generated text shows its confidence and its source paragraph; "I don't know, ask your teacher" is a first-class answer.
8. **Everything is connected.** Every object (paragraph, term, node, quiz item, question) has one address, and every mention of it is a link to it.
9. **Adaptive, not squeezed.** Each window size gets a layout designed for it (section 3b), not the desktop layout shrunk.

---

## 3a. Pages, tabs and how they connect

**Today in the code (checked 2026-12-10):**
- Learner ([hooks.ts](services/learner/src/state/hooks.ts)): five hash routes (`home`, `join`, `chapter/:id?view=`, `settings`, `privacy`). Inside a chapter the
  Chapter/Ask/Study tab is React state ([Chapter.tsx](services/learner/src/routes/Chapter.tsx)), not the URL; `?view=` only sets the first tab. Study tools
  (map, cards, quiz, terms, summary, voice, ladder, previews) open *inside* the Study panel from local state ([Study.tsx](services/learner/src/components/Study.tsx)),
  so none can be linked to, reloaded or reached with Back. Panels stay mounted and are hidden with CSS, which already keeps their state when switching tabs (keep that).
- Studio: seven pages. The chapter workspace's Sources/Review/Outputs tabs are React state ([Workspace.tsx](services/studio/src/components/Workspace.tsx)), not the URL.
  Insights already deep-links a flagged sentence into review with `?sentence=` ([insights page](services/studio/src/app/classes/[classCode]/insights/page.tsx)), so
  that link exists and keeps its parameter name. No breadcrumbs; the top nav has Classes, Commons and Settings.

The redesign splits crowded screens into focused pages and tabs, gives each one an address, and links them along the real flows.

### 3a.1 Learner app map (hash routes, so it keeps working offline and from a static host)
```
#/                                   Home: Today card, Continue, Chapters, Teacher notes
#/login                              Sign in with email and password (2026-12-11; #/join?code= now opens this)
#/reset?token=                       Choose a new password from an emailed link
#/review                             Today's review across all chapters (FSRS queue)       [new]
#/progress                           Progress, local only                                  [new]
#/chapter/:id                        Chapter workspace, opens on the last tab used
#/chapter/:id/read?level=&p=         Reader at a paragraph and level
#/chapter/:id/ask?p=&q=              Ask, optionally about a paragraph or prefilled question
#/chapter/:id/study                  Study hub (tiles)
#/chapter/:id/map?node=              Mind map, full screen, focused on a node              [new page]
#/chapter/:id/cards                  Flashcards for this chapter                           [new page]
#/chapter/:id/quiz?item=             Quiz                                                  [new page]
#/chapter/:id/glossary?term=         Glossary list and term detail                         [new page]
#/settings/(reading|language|storage|data)                                                 [split into tabs]
#/privacy
```

### 3a.2 Studio app map (Next.js paths)
```
/                                                Classes dashboard
/classes/:code                                   Class: chapters board (Sources > Drafting > Review > Approved > Built > Published)
/classes/:code/chapters/:id                      Chapter workspace, tabs below; the publish checklist is always visible
  .../sources                                    Uploaded files, OCR and page previews
  .../review?sentence=&filter=                   Triage review canvas at a sentence, with a filter (keeps today's ?sentence= name)
  .../glossary?term=                             Term manager
  .../mindmap?node=                              Mind-map editor
  .../quiz?item=                                 Quiz and flashcard editor
  .../audio                                      Voice, spot-check, regenerate
  .../publish                                    Checklist, build and publish history
/classes/:code/insights?tab=help|confusing|questions
/classes/:code/questions/:qid                    One escalated question, reply composer
/classes/:code/members                           Teachers and reviewers (after accounts, 6.2)
/commons, /settings/(profile|security|providers|retention), /login
```

### 3a.3 Connection rules (the "everything links" contract)
| From | To |
|---|---|
| Citation chip in an answer | `read?p=` with the paragraph highlighted and announced |
| Mind-map node | `read?p=` for its first source paragraph; "Ask about this" opens `ask?p=&q=` |
| Glossary term in text | Term popover; "See all uses" opens `glossary?term=` |
| Wrong quiz answer | The source paragraph, then back to the same quiz item |
| Today card | The exact sentence to resume, the due review, the unread reply |
| Studio "confusing" heatmap row | `review?sentence=` with the editor open at that sentence (exists today from Insights; extend to the heatmap) |
| Studio escalated question | `questions/:qid`; "Add to Q&A" creates an item in the next version |
| Studio "Preview as student" | The learner route for the same chapter, tab and paragraph |

- **History:** switching tabs **replaces** the history entry; opening an object (node, term, sentence, question) **pushes** one, so Back goes "back to what I was
  looking at", not through every tab. Every parameter is validated against an allow-list and falls back to a sensible default (2.13).
- **Nothing is lost when moving:** tabs keep their state (scroll position, reading level, audio position, Ask draft, expanded map nodes) for the session;
  the last place in each chapter is stored in IndexedDB so "Continue" is exact.
- **Way-finding:** studio has breadcrumbs (Class > Chapter > Tab) and a keyboard command palette (`Ctrl+K`) to jump to any class, chapter, sentence id or
  setting; the learner gets a "Back to where you were" chip after following a link across tabs. (The palette is my proposal; I found no specific evidence for it.)
- **Every page has four designed states:** loading (skeleton), empty (illustration plus the one action that fixes it), error (plain cause and retry), and
  offline (what still works). A state matrix per page is part of the Phase 1 exit.
- **Transitions:** same-document View Transitions (cross-fade between tabs; a shared-element morph from the map tile to the full-screen map), feature-detected,
  under 250 ms, off under `prefers-reduced-motion` (2.13). The learner uses its own hash router, so call `document.startViewTransition` directly.

### 3a.4 Core flows to design and test end to end
1. **Learner daily loop:** Home > Today > resume reading at the sentence > tap a term > back > Study > Map > node > Ask about this > answer with citation > open
   the paragraph > Quiz on this branch > Today shows "done".
2. **Learner first run:** QR join > install with progress > first chapter opens in Read at Standard level with a 3-step coach mark (skippable).
3. **Teacher publish loop:** create class > upload PDF > draft job (progress, quota pause visible) > triage review > lock glossary > check map and quiz > approve
   > build > publish > share code or QR.
4. **Teacher improve loop:** Insights > "6 learners confused here" > fix sentence > republish (delta size shown) > the learner sees "Updated: 1 paragraph".
Each flow becomes a Playwright test and a step group in `scripts/e2e.py`.

---

## 3b. Adaptive layout for every window size

**Today in the code (checked 2026-12-10):**
- Learner ([app.css](services/learner/src/styles/app.css)): breakpoints at 768 and 1024 px. Under 768, one panel and a bottom tab bar; 768 to 1023, two columns
  (Chapter plus Ask or Study); 1024 and up, three fixed-ratio columns (1.4 : 1 : 1) with each panel capped at `calc(100dvh - 190px)`, a magic number that breaks
  when the header or audio dock changes height. Reading width is already capped at 70ch. No resizing, no collapsing, no container queries, no safe-area padding.
- Studio ([globals.css](services/studio/src/app/globals.css)): breakpoints at 640, 768 and 1024 px. Sources is a fixed 260 px column and Outputs a fixed 320 px
  column from 1024 up, so on a 1024 px laptop the review editor gets about 400 px. No resizing or collapsing; nothing extra on large monitors.
- Both apps pick breakpoints independently. Migration: move both to the shared size classes below, replace the fixed heights with a grid shell
  (`header / panes / dock`) sized with `svh`, and replace fixed column widths with resizable panes.

### 3b.1 Size classes (shared constants for both apps, in CSS px)
| Class | Width | Typical device |
|---|---|---|
| Compact | under 600 | phones in portrait |
| Medium | 600 to 839 | small tablets, phones in landscape, split-screen |
| Expanded | 840 to 1199 | tablets in landscape, small laptops |
| Large | 1200 to 1599 | laptops and desktops |
| Extra-large | 1600 and up | big monitors |

Thresholds follow Android/Material (2.13); large and extra-large are working values. Height matters too: a phone in landscape (under 480 tall) is treated as
"compact height" and drops the bottom bar for a side rail. A `useSizeClass()` hook uses `matchMedia` (not resize listeners), and CSS uses the same numbers.

### 3b.2 Learner layouts per class
| Class | Chapter workspace | Navigation | Overlays |
|---|---|---|---|
| Compact | One pane at a time: Read, Ask or Study (as NotebookLM's app does with Sources/Chat/Studio) | Bottom tab bar, audio dock sits above it | Bottom sheets for term, node detail, citation preview |
| Medium | Two panes: Read (primary) plus one supporting pane (Ask or Study), switchable | Navigation rail | Side sheets |
| Expanded | Three panes as today, supporting panes collapsible | Rail | Side sheets or popovers |
| Large / XL | Three panes, **reading column capped at about 70 characters**, extra space goes to Ask/Study, never to line length | Rail with labels | Popovers |

This is Material's *supporting pane* layout: reading is primary (about two-thirds), helpers move into a sheet on phones. Home uses the *feed* layout.

### 3b.3 Studio layouts per class
| Class | Chapter workspace |
|---|---|
| Compact | Triage only: next item, verify, flag, reply to questions; a clear note that full editing is better on a larger screen, but nothing is blocked |
| Medium | *List-detail*: sentence list (fixed width) plus editor (flexible) |
| Expanded | Sources, Review and Outputs as resizable, collapsible panes |
| Large / XL | Same, plus the source PDF page as a persistent side sheet next to the sentence being edited |

### 3b.4 Rules that make it feel production grade
- **Resizable panes** with a keyboard-operable splitter (WAI-ARIA window splitter), min/max widths, double-click to reset, collapse buttons as the non-drag
  alternative (WCAG 2.5.7), sizes saved per device, and an **auto-collapse order** when the window narrows (Outputs first, then Sources).
- **Container queries for components** (tiles, cards, quiz options, citation previews, node detail) so they fit the pane they are in; media queries only for the frame.
- **Fluid type and spacing** with `clamp()` in `rem`; never block user zoom. Pass WCAG reflow at 320 px wide and text resize to 200% (from my knowledge of 1.4.10 and
  1.4.4) and a 400% zoom check.
- **Phone viewport:** `svh` for full-height shells, `dvh` only where an element must track the visible area, `viewport-fit=cover` with safe-area padding,
  and the Ask input kept above the on-screen keyboard (VisualViewport fallback). Test on real Android Chrome and iOS Safari (2.13).
- **Input-aware:** `pointer: coarse` gets larger targets and no hover-only actions; keyboard shortcuts are shown only to fine-pointer users and always
  have a visible button too.
- **Text expansion:** Hindi and other Indic strings run longer and Devanagari needs more line height; design with Hindi strings and a +40% pseudo-locale, never
  fixed-width buttons.
- **No layout shift:** reserve space for images, figures, audio dock and banners; skeletons match final sizes; target CLS near 0 on every page.
- **Test matrix (Playwright projects + visual snapshots, light and dark):** 360x800, 412x915, 800x360 (landscape phone), 600x960, 768x1024, 1024x768, 1280x800,
  1440x900, 1920x1080, 2560x1440, plus 200% zoom. Real devices: one low-end Android, one mid Android, one iPhone, one tablet.

---

## 4. Learner app redesign

### 4.1 Information architecture
```
Home (class)          Chapter workspace                    Me
- Today               - Read   (Source | Standard | Simple) - Reading comfort
- Continue            - Ask    (grounded tutor)             - Progress and recap
- Chapters            - Study  (workbench tiles)            - Data and consent
- Teacher notes                                             - Language and offline storage
```
Mobile keeps three bottom tabs (Chapter, Ask, Study). Desktop keeps three columns. New: a **Home "Today" card** and a **Progress** screen.

### 4.2 Screens and what changes
| Screen | Redesign |
|---|---|
| Home | "Today" card (continue reading at the exact sentence; N flashcards due; one quiz question; unread teacher reply). Chapter cards show a ring for installed/ready, a delta size for updates, and a verified-share chip. Offline-ready state is a single clear sentence, not three badges. |
| Reader | Sentence-level actions collapse into a long-press / selection sheet (Listen, Confusing, Save word, Ask about this) instead of three buttons under every paragraph. Sticky reading-level segmented control. Focus mode (one paragraph at a time, large text). Compare view gets a synced scroll and word-level diff highlighting. Equation blocks get step-by-step reveal with spoken steps. |
| Audio | Docked player gains sleep timer, per-sentence loop, and follow-along scroll lock; word-level highlight only if the pack supplies timings (see 6.4). Captions are always on (the text is the caption). |
| Mind map | Rebuilt as a NotebookLM-grade map with smooth expand and fold, a full-screen page, node-to-chat and phone support. Full spec in **4.5**. |
| Flashcards and quiz | FSRS scheduler (section 6.1), four ratings, "due today" queue, wrong answers link to the paragraph and offer an easier sibling question. Quiz review shows the misconception note the teacher wrote, if any. |
| Ask | Answer card with numbered citation chips, "try first" prompt in hint mode (skippable), a closing retrieval question, "Send to teacher" with an explicit consent sheet, and an honest offline state ("closest paragraphs, saved to ask later"). |
| Progress (new) | Per chapter: terms known, quiz accuracy trend, flashcard retention estimate, time listened. Local only; shared with the teacher only when the learner turns sharing on. No ranks. |
| Reading comfort (new panel) | Text size (4 steps exist), line spacing, letter and word spacing, line length, font (Noto only, no gimmick fonts), contrast, calm mode, read-aloud speed, with a live preview paragraph. |
| Sign in (was Join) | Email and password, "Forgot your password?", choose-your-own after a temporary password, a "not in a class yet" screen; language picker. Classes come from the account (2026-12-11). |

### 4.3 Visual system
- Keep the NotebookLM-like calm surfaces already shipped; add: a **type scale** (14/16/18/22/28/36), **spacing scale** (4/8/12/16/24/32/48),
  **elevation** (3 levels; already 2), **motion tokens** (100/150/200 ms, all disabled under `prefers-reduced-motion`), and **state colours**
  that never carry meaning alone (icon plus text).
- Subject colour accents per class (8 curated pairs, contrast-checked in light and dark) so a learner with several classes can tell them apart.
- Bundle two more Noto subsets only when a class needs them (Kannada, Tamil, Telugu, Bengali, ...), loaded on demand and cached; today only Latin and Devanagari ship.
- Illustrations: a small open-licence set (own-drawn, SVG, under 30 KB each) for empty states.

### 4.4 Performance and device budgets (to be measured, not assumed)
- Target a mid-low Android (2 GB RAM). Budgets to **set after measuring a baseline**: first load JS gzip under 150 KB (today about 141 KB), INP under 200 ms
  (the HTTP Archive Web Almanac uses 200 ms as "good" ([Web Almanac 2025](https://almanac.httparchive.org/en/2025/performance))), cold start to readable under 3 s on a throttled profile.
- Add a Lighthouse CI step and a Playwright trace on a CPU-throttled profile. Use `Navigation Preload` with the service worker if start-up latency shows up.
- Do not depend on Periodic Background Sync; sync on open, on visibility and after actions (already how the outbox works).

### 4.5 Mind map: NotebookLM-grade, and better on phones
**Today** ([MindMapVisual.tsx](services/learner/src/components/study/MindMapVisual.tsx)): a fixed-width SVG for three levels, zoom buttons only, no pan or
pinch, no animation, labels cut at 18 characters, embedded inside the Study panel. The tree view ([MindMap.tsx](services/learner/src/components/study/MindMap.tsx))
already follows the ARIA tree pattern and stays.

**Where the map lives (three environments):**
1. **Preview card** in Study: the first two levels, static, with "Open map". Tapping it morphs into the full view (View Transition, 3a.3).
2. **Full-screen map page** `#/chapter/:id/map?node=`: the canvas fills the screen; toolbar top right as in NotebookLM (expand all, collapse all, levels 1/2/3,
   fit, zoom -/+, download, exit), plus a view switch (Map | Outline | Memory test) top left.
3. **Map with a supporting pane** on expanded windows and up: map on the left, the selected node's detail on the right (summary, source paragraphs, Ask, Quiz).
   On phones the detail is a bottom sheet with three heights (peek, half, full).

**Layout:**
- Left-to-right tidy tree from d3-hierarchy using **measured** node sizes, so long labels wrap to at most two lines instead of being cut (full text in the detail).
- Each top-level branch gets one accent colour from a contrast-checked palette; connectors are smooth curves in the branch colour at low emphasis.
- Optional balanced layout (branches on both sides of the root) for wide screens; right-to-left mirrored automatically for RTL languages (Urdu) later.
- Node anatomy: label, chevron button on parents with a **child-count badge when folded** ("+4"), a star for exam-important, a tick for teacher-verified.
  Label tap selects; chevron tap folds or expands. Two separate targets, each at least 24 px with 44 px spacing on touch.

**Expand and fold motion (the "smooth" part):**
- Children grow out of the parent's position and fade in on expand; on fold they shrink back into the parent and fade out; siblings slide to new places;
  connectors redraw along with them. Animate **transforms and opacity only**, from computed start and end positions.
- Duration about 200 to 280 ms with a decelerate curve for entering items and a standard curve for moving items (secondary M3 guidance; tune by eye on a phone).
  Spring physics is an option to evaluate (2.12).
- **The tapped node stays put on screen:** after relayout, the viewport pans by the node's movement so the user's eye does not have to chase it (2.12, mental map).
  If new children land off screen, pan gently just enough to show them.
- Expand all / level N animates level by level (staggered about 40 ms) so it reads as growth, not a jump. "Focus branch" dims everything else and fits the branch.
- `prefers-reduced-motion` and the app's calm mode: no movement, instant swap, focus ring only.

**Zoom and pan:**
- Fit to screen on open, then pinch or Ctrl/⌘ + wheel to zoom (25% to 200%), drag or two-finger scroll to pan, double-tap empty space to fit. `touch-action: none`
  on the canvas only, so the rest of the page scrolls normally (2.12).
- Every gesture has a button or key: `+`/`-` zoom, `0` fit, arrow keys pan when the canvas (not a node) has focus. No operation requires dragging (WCAG 2.5.7).
- A small overview (minimap) appears only when the map is larger than the screen, hidden on compact.

**Node to chat and back to the text (what makes it more than a picture):**
- "Ask about this" sends "Explain <node> from this chapter" to Ask with the node's paragraphs as context; the answer is grounded and cited, offline from
  `qa.json` and online through the tutor gateway, exactly like other questions. On wide screens the answer opens in the supporting pane so the map stays visible.
- "Read this part" goes to `read?p=` with the paragraph highlighted; "Quiz me on this branch" builds a short quiz from items linked to those paragraphs.
- "Listen" plays the node's summary with the existing audio.

**Memory-test mode:** labels below the selected level are hidden; tap to reveal; each reveal is self-rated and feeds the FSRS queue (6.1).

**Keyboard and screen readers:** the canvas renders nodes in tree order with `treeitem` semantics, `aria-expanded` on parents, roving tabindex and APG arrow keys
(Right expands or moves to the first child, Left folds or moves to the parent, Up/Down move between visible nodes, Home/End, `*` expands siblings). A polite
live region announces "Photosynthesis expanded, 4 subtopics". The focused node is always scrolled into view and never hidden under the toolbar (2.4.11).
The Outline view remains the recommended view for screen-reader users, and the toolbar offers it.

**State and export:** expanded nodes, zoom and pan are remembered per chapter in IndexedDB; `?node=` deep-links to a node (used by citations and the studio preview).
Download renders the current view to PNG or SVG fully offline; print uses the Outline view.

**Library choice:** learner: d3-hierarchy for layout plus a small custom SVG renderer with Pointer Events (or d3-zoom), lazy-loaded only on the map page to keep
first load small. Studio editor: React Flow (MIT), whose own expand/collapse example uses the same d3-hierarchy layout, so both apps lay out identically. Measure the
bundle cost before committing; fall back to markmap (MIT) if it meets the motion and accessibility bars with less code.

**Acceptance (measure, do not assume):** fold/expand at 50 fps or better on a 4x CPU-throttled profile and on the low-end test phone with a 150-node map; map page
interactive within 300 ms of opening on a mid phone; axe clean; keyboard-only and TalkBack/NVDA sessions completed; works offline; works at 360 px and at 2560 px.

---

## 5. Teacher studio redesign

### 5.1 Information architecture
`Classes` (dashboard) > `Class` (chapters, insights, questions, members) > `Chapter workspace` (Sources | Review canvas | Outputs, with a persistent
**publish checklist**). Settings: profile, security keys, notification and retention, provider and quota (admin only).

### 5.2 Review canvas (the heart of the studio)
Today: a long scroll of paired textareas. Redesign:
- **Triage first.** Open on "Items to check", ordered by risk: number or equation mismatch, missing citation, low confidence, back-translation
  difference, locked-term violations. One key moves to the next item (`J`/`K`), `V` marks verified, `E` edits, `F` flags for a colleague.
- **Diff-aware editing.** The right pane shows the AI draft versus the teacher's edit with word-level diff; "revert to AI" per sentence.
- **Source anchoring.** Clicking a sentence highlights the source paragraph and PDF page crop (the pipeline already knows the page; store a thumbnail
  per paragraph in the draft media folder).
- **Glossary in context.** Locked terms are chips inside the text; a side panel lists proposed terms with accept/lock/reject, and shows where each is used.
- **Confidence lens.** A toggle tints sentences by confidence and status (verified, draft, flagged) with icons, never colour alone.
- **Autosave with visible state.** Already present; add an undo history per sentence and a "what changed since last publish" view.
- **Publish checklist** (sticky): all flags resolved, every sentence verified or explicitly accepted, glossary locked, quiz answers checked, second
  reviewer done, figure descriptions reviewed, audio spot-check done, licence confirmed. Approve is disabled with a plain reason until the list is green.

### 5.3 Insights v2: answer three questions
1. **Who needs help today?** A privacy-safe list of *groups*, not named children: "6 learners got the photosynthesis quiz wrong twice". Learner ids stay
   pseudonymous; show a group only above a minimum size (for example 5) so a small class cannot identify a child.
2. **What is confusing?** Sentence heatmap from "This is confusing" flags, ranked by count, with a one-click "fix this sentence" that opens the editor at that sentence.
3. **What did they ask?** Escalated questions grouped by paragraph, an AI-suggested reply (drafted from the chapter, clearly marked, teacher edits before sending),
   and "add to Q&A" so the next version answers it offline.
Plus: quiz item analysis (most chosen wrong option, which the contract already carries) turned into a suggested misconception note.

### 5.4 Mind-map editor (replace the form)
- A visual editor with a **tree outline as the primary, accessible view** and a React Flow canvas (MIT) as the secondary view
  ([React Flow](https://reactflow.dev/learn/advanced-use/accessibility)), sharing the learner's layout and motion rules from 4.5 so the teacher sees what learners will see. Add, rename, move and delete nodes by keyboard
  (`Enter` add sibling, `Tab` add child, `Shift+arrows` reorder) and by buttons, so no operation requires dragging (WCAG 2.5.7).
- Grounding is enforced in the editor: a node cannot be saved without at least one valid paragraph id; the picker shows the paragraph text.
- "Regenerate this branch" asks the model for a replacement subtree for one node, and shows a diff before accepting.

### 5.5 Class and people management
- Roster of **teachers and reviewers** (not learners). Roles: `admin` (school), `teacher`, `reviewer`.
- Class page: code and QR (already), printable class card, chapter pipeline board (Sources, Drafting, Review, Approved, Built, Published) with
  quota and job status, and a "what learners see now" preview.
- Activity log (who edited, approved, published, replied), exportable.

### 5.6 Visual system
Same shared tokens as the learner, denser type scale, 40 px minimum targets (never the current 28/36), full keyboard map shown in a `?` overlay,
dark theme parity, and an empty-state illustration per page.

---

## 6. New features (ordered by value for learners per unit of effort)

### 6.1 FSRS review queue and daily recap (learner) - **high value, small**
- Add `ts-fsrs`; store card state in IndexedDB (`progress.cards[cardId]`); four ratings; due queue across flashcards and quiz items; "Today" card on Home.
- Offline-only, no server. Events stay append-only (`flashcard_reviewed` with rating and due interval, no card text).
- Acceptance: due-card counts match the library on a fixed fixture; works with the device clock offline; export and import keeps state.
- Risk: parameters tuned for adults; ship defaults, add a "shorter intervals" setting for children.

### 6.2 Real teacher accounts, roles and audit log (studio) - **high value, medium**
> **Superseded 2026-12-11 (owner decision):** built first with passkeys and invite codes (Phase 3a), then replaced by email and
> password for everyone, including students, with an `/admin` console, temporary passwords, emailed reset links (Gmail App
> Password) and per-account throttling. The roles, class membership and audit log below were kept. See `contracts/CHANGELOG.md` 2.0.0.
- Passkeys (WebAuthn) as the primary login, a device-bound magic link as fallback, and school-admin invite codes for offline setups
  (section 2.6). Sessions as short-lived signed cookies for the studio web, bearer tokens for scripts. Remove the shared `STUDIO_TOKEN` in production mode.
- Tables: `users`, `credentials`, `roles`, `audit_events`. Lock holder becomes a user, not a tab id.
- Contract: additive `X-User` echo and `GET /v1/me`; the learner-facing public routes are unchanged.
- Acceptance: login without a password on desktop and phone; a locked chapter shows the editor's name; audit shows approve/publish with user and time; 3.3.8 passes (no cognitive test).

### 6.3 Visual mind-map editor with grounding (studio) - **high value, medium** (section 5.4)

### 6.4 Word-level audio timing and better voices (pipeline + learner) - **medium value, medium**
- Today audio is per sentence. Add optional word timings (from forced alignment or provider output) in `audio.json` as an additive optional field, so the
  learner can highlight words and the "Listen from here" action is exact.
- Provider table per language (section 2.8): Gemini TTS default; Sarvam Bulbul or Bhashini as alternatives where quality is better for a language.
  A native speaker rates each language/voice before it is enabled for real classes; the studio shows the rating.
- Keep the content-addressed audio cache; include provider, voice and model id in the cache key (already prefix-keyed).

### 6.5 Insights v2 with privacy floor (studio + studio-api) - **high value, medium** (section 5.3)
- New insight endpoints are additive. Minimum group size, no learner id in any response (already tested), and a retention setting.

### 6.6 Pack sharing and classroom hub (learner + registry) - **medium value, medium to large**
- Phase A (small): "Share this chapter" via the Web Share API with a file, import verifies hashes (already built); add a QR that points to the class join link.
- Phone-to-phone transfer is not planned (decided 2026-12-15). Sharing stays as the Web Share file, USB or WhatsApp. Static export of the registry (`export_static.py`) already supports a school Wi-Fi mini server.

### 6.7 More languages with a quality gate (pipeline + eval) - **high value, large**
- Enable `kn`, `ta`, `te` one at a time. A language is **off by default** until: a native reviewer has rated 50 sentences (adequacy and fluency), chrF++
  against a human reference is recorded with `eval/`, the TTS voice passes a listening check, and the Noto font subset ships. The studio shows the gate state.
- Use the eval harness already in `services/platform/eval`; publish the numbers with n.

### 6.8 Printable and accessible exports (studio) - **medium value, small**
- Export a chapter as an accessible PDF/HTML handout (tagged headings, alt text, glossary, QR to the live chapter) so textbooks and print can link to
  digital content, the DIKSHA-style QR habit already in the product plan. Build with print CSS from the same renderer as Preview.

### 6.9 Glossary Commons, real but opt-in (platform) - **medium value, medium**
- A small review workflow: teachers submit locked terms with attribution and an open licence; a reviewer who is not the author approves; a read-only
  JSON feed per language is served by the registry; the studio offers "start from Commons terms". Keep it a mock until 6.2 (accounts) exists.

### 6.10 Teacher voice notes and quick replies (studio + learner) - **small**
- Record a 30-second voice reply (browser MediaRecorder, stored as Opus in the reply payload, size-capped). The learner plays it offline once downloaded. No
  audio from learners is ever uploaded (kept as a hard rule in the plan).

### 6.11 Observability and operations (all services) - **medium value, small**
- `GET /v1/metrics` (Prometheus text, no PII) on each service, structured JSON logs (already), a `scripts/doctor.mjs` that checks ports, ffmpeg, disk, key
  presence (never printing it), and DB health. Windows service and systemd unit templates (no Docker) plus Caddy for HTTPS; a nightly `backup.mjs` scheduler example.

### 6.12 Registry v2 layout: namespace packs by class (platform) - **fixes a real defect**
- Today `packs/{chapterId}/{version}` is global: two classes with the same chapter id collide with a 409 (found in the real E2E). Propose an additive
  route family `packs/{classCode}/{chapterId}/{version}` while keeping the old path readable; the class index points to the new `manifestUrl`. Change request to
  the integrator; no learner change is needed because the app follows `manifestUrl`.
- **Built 2026-12-10** (contracts 1.0.3): packs live under a separate prefix, `class-packs/{classCode}/{chapterId}/{version}`, because a class code and a
  chapter slug can look alike (`123456` is both). Correction to the note above: the learner built file URLs from `chapterId` and `version`, so it now
  follows the `manifestUrl` folder, and a pack already installed for another class is reused when its content hash matches. The tutor gateway reads from
  the same folder. The studio no longer refuses a chapter id used by another class.

### 6.13 Tutor quality program (gateway + eval) - **high value, medium**
- Calibrate `MIN_SIMILARITY` and the lexical threshold on a real chapter with `tutor_eval.py` (at least 40 questions, a third out of scope). Add a
  per-chapter evaluation run to the studio ("tutor check"): the teacher sees which of their own questions were refused or answered wrongly before publishing.
- Add answer styles tied to the evidence in 2.3: "explain simply", "check my understanding" (asks one retrieval question), "exam revision".

### 6.14 Things deliberately **not** in this plan
Learner accounts or phone numbers, leaderboards and streak mechanics, push notifications, a student-to-student chat, uploading learner voice to any AI
service, ads, third-party analytics or fonts, and any claim of learning gains that has not been measured.

---

## 7. Phased roadmap

| Phase | Goal | Contents | Exit criteria |
|---|---|---|---|
| **0. Prove and stabilise** (1 to 2 weeks) | Trust what exists | First green GitHub Actions run; real Gemini smoke test and model-id fix; Lighthouse and low-end device baseline; Hindi review of UI strings and golden chapter; calibrate tutor thresholds; registry v2 layout (6.12); studio targets to 40 px | CI green on `main`; `gemini_smoke.py` all PASS with a real key; baseline numbers recorded |
| **1. Design foundation** (3 weeks) | One design system, one app map, every window size | Shared token package and size-class constants (3b.1); new route maps and link rules for both apps (3a); adaptive shells per size class with resizable panes (3b.2, 3b.3); page state matrix; learner Home "Today", Reader sheet actions, Reading comfort panel, Progress screen; studio shell, chapter tabs, class dashboard, publish checklist | axe zero serious in light and dark; Playwright snapshots across the full 3b.4 matrix; every route deep-links and survives reload and Back; reflow at 320 px; WCAG 2.2 AA manual pass on the new screens |
| **1b. Mind map v2** (2 weeks, can run in parallel) | NotebookLM-grade map | Full-screen map page, measured layout, expand/fold motion with anchored node, zoom/pan/pinch with button equivalents, node-to-Ask/Read/Quiz, memory test, export, phone bottom sheet (4.5) | 4.5 acceptance numbers recorded on the low-end phone; keyboard and screen-reader sessions done |
| **2. Learning value** (3 weeks) | Better studying | FSRS queue and recap (6.1); tutor answer styles and retrieval question (6.13); mind-map memory test feeding FSRS; flashcard and quiz review with misconception notes | Unit tests on scheduling; Playwright offline scenario for a full daily review; no new network calls |
| **3. Teacher power** (3 to 4 weeks) | Confidence and control | Accounts and roles (6.2); triage review canvas; diff-aware editing; visual mind-map editor (6.3); Insights v2 (6.5); audit log | Two real users approve a chapter together; keyboard-only full review; privacy floor tested |
| **4. Reach** (3 to 4 weeks) | More languages and sharing | Provider table, language quality gates, first non-Hindi language (6.7); word timings and voice choices (6.4); accessible export (6.8); sharing Phase A (6.6); operations pack (6.11) | Native reviewer sign-off with numbers; a Kannada or Tamil chapter built and read on a real phone |

Effort ranges are my estimates for one experienced developer per lane and are **unmeasured**.

### 7.1 Build status (updated 2026-12-10)

| Phase | Built | Verified by | Not done or not verified |
|---|---|---|---|
| 0 | Registry layout v2 (6.12): packs stored per class, the same `chapterId` works in many classes, old `/packs` paths still served; learner and tutor follow `manifestUrl`; studio targets 40 px | Registry tests (39, including two classes with one chapter id, auth, path escapes, static export, move from v1); gateway tests; learner install tests; studio API tests 47/47; real-stack `scripts/e2e.py` 30/30 twice in a row with the same chapter id | GitHub Actions run (needs a push); Gemini smoke test (no key); Lighthouse and low-end phone baseline; Hindi review; tutor calibration |
| 1 | Shared tokens and size classes (`design/`); learner hash router with deep links; adaptive shells and resizable panes in both apps; Today, Progress, Reading comfort, paragraph actions; studio breadcrumbs, URL-held panel and tab, collapsible columns, publish checklist | Learner unit and Playwright tests (overflow matrix at 10 sizes, deep links, reload, Back, axe light and dark); studio tests, `next build`, browser check at 390/700/1280/1700 px with axe; full real-stack `scripts/e2e.py` 29/29 | Manual WCAG 2.2 pass and screen-reader sessions; studio class dashboard redesign; studio Playwright suite (checked by a one-off script only) |
| 1b | Full-screen mind map: measured layout, animated expand and fold with anchored node, zoom, pan, pinch, tree view, outline, node details as side pane or phone sheet, export, memory test | Playwright map tests on desktop and phone; axe | Timings on a real low-end phone (4.5 numbers) |
| 2 | FSRS review queue across chapters (`#/review`, ts-fsrs, IndexedDB `reviews` table); four ratings with interval labels and keys 1 to 4; quiz answers and map memory test feed the schedule; misconception notes in review; Study settings (new items per day, shorter intervals); progress backup and restore file; tutor mode `check_understanding` and "Show me the answer" after a hint | Unit tests compare scheduling with ts-fsrs on a fixed history and fixed due counts, plus backup round trip; Playwright offline daily review with no new network calls; tutor-style Playwright test; gateway tests | Whether the default intervals suit children (not measured; the "tutor used before attempt" event is logged, see 3d) |
| 3a | Teacher accounts (6.2): passkeys (SimpleWebAuthn) and optional passphrases (scrypt), one-time invite codes, sessions in an HttpOnly cookie plus a client header for writes, personal API tokens, the shared token in local mode only; roles admin, teacher, reviewer and class membership (non-members get 404); lock shows the editor's name; approval by the signed-in person; activity log per class and studio with safe CSV; sign-in, welcome, Settings (account, people), class Members pages *Sign-in replaced on 2026-12-11 by email and password (contracts 2.0.0).* | Studio tests 64/64 (accounts 17, including a software passkey for registration, sign-in, replayed challenge, wrong origin and counter replay, and contract checks of every new response); `next build`; browser walk in production mode with a virtual authenticator: invite, add passkey, sign out, passkey sign-in, reviewer on a 390 px phone signing off in the workspace, no horizontal overflow | Magic-link fallback (no email service); real phone passkey on Android and iOS; axe run on the new pages; WCAG 3.3.8 manual check |
| 3b | Review canvas core (5.2): "Items to check" as one queue per sentence ordered by risk (numbers and equations, missing citation, flagged for a colleague, low confidence, back-translation, terms, OCR); keys J/K next and previous, E edit, Esc back, V verified (settles that sentence's flags), F flag for a colleague; word-level diff against the AI draft or the last published version with "revert" and per-sentence undo; "only changed sentences" (what changed since last publish); confidence lens with icon and words; studio keeps the AI and published revisions (`draft/baselines`) | Unit tests for queue order, wrap-round, word diff (including Devanagari), lens and actions; API flow test checks baselines before and after edits and publish against the contract; browser walk with keyboard only through J, K, E, Esc, revert, undo, V, autosave, lens, changed-only; no overflow at 390 px; axe clean | Source anchoring with PDF page crops (needs the pipeline to render and store a thumbnail per paragraph; the English source sentence already sits next to each edit); screen-reader session on the canvas. Glossary chips and undo across visits are done in 3e |
| 3c | Visual mind-map editor (5.4, 6.3): outline tree as the primary view with keys (arrows, Enter add, Tab add child, Shift+arrows reorder and change level, F2 rename, Delete with undo) and buttons for every action; map view drawn with the learner's own layout code (moved to `design/map-layout.ts` and shared), click to select, drag a node onto another to move it, never required; paragraph picker enforces citations; "Regenerate this branch" asks the pipeline (`POST /v1/mindmap/branch`) for a grounded subtree with fresh ids and shows now and proposed before anything changes | Pipeline tests (subtree with fresh ids, single card, validation, quota); studio API test (proposal not saved, root refused, quota 429 with retry, outage 503) and outline helper tests; learner unit and Playwright map tests after the layout move; browser walk: outline keys, delete and undo, autosave, drag to reparent, regenerate and accept with a new revision on the server, axe clean in both views, no overflow at 360 px | React Flow was not used (the shared layout already gives what learners see); drag on a real touch screen; screen-reader session |
| 3d | Insights v2 (5.3, 6.5): three tabs (who needs help, what is confusing, what did they ask) held in the URL with arrow-key tabs; privacy floor `INSIGHTS_MIN_GROUP` (default 5) on every learner-derived list with a count of what was held back, no learner id in any response; groups stuck on a quiz item or card (two misses each in 14 days); sentence heatmap ranked by distinct learners with the sentence text and "Fix this sentence"; questions grouped by paragraph with an AI-drafted reply (`POST /v1/suggest/reply`, marked as a draft, edited before sending) and "Add to Q&A"; quiz item analysis with the question, the popular wrong answer, "asked the tutor first" rate (new optional `tutorUsedFirst` event field) and an AI-suggested misconception note; edits from Insights go through `draft/quick-edit` as a new revision, refused while the chapter is open, chapter back to review; retention setting `EVENTS_RETENTION_DAYS` | Studio API tests: privacy floor at 5 and at 3 with hidden counts, no learner id; quick edits (Q&A, note, validation, 423 while locked, revisions); suggestions (grounded, nothing saved, 404, 422, 429, 503); every response checked against studio-api.yaml; pipeline tests for both suggest endpoints; learner unit test for the tutor-first flag; browser walk with 6 seeded learners: groups, tutor-first rate, AI note saved, heatmap, AI reply sent, Q&A added, axe clean on all tabs, no overflow at 360 px | Real Gemini quality of suggested replies and notes; teachers' view on whether 5 is the right floor for small classes |
| 3e | Class page (5.5): chapter board by stage (Sources, Drafting, Review, Approved, Built, Published) with job progress, quota pauses and who is editing; AI quota line; printable class card (QR, code, three steps, print stylesheet); "What learners see now" preview of the last published revision (`draft/published`). Review canvas leftovers: glossary terms as chips inside the text with a term panel (meaning, where used, accept and lock, unlock, reject that keeps the words as plain text); per-sentence undo kept on the device for 30 days and wiped at sign-out | API test that the published view stays on the published revision after a later edit; unit tests for undo persistence (cap, reload, expiry, sign-out wipe) and for term usage, lock and reject (no orphan markers); browser walk: keyboard-only review from the first flagged sentence to Approve (J, V, Tab, typing, Enter) with no mouse, term panel, board, card in print mode, published preview, axe clean, no overflow at 360 px | Printing on a real printer; PDF page crops for source anchoring (see 3b) |
| 4 (operations, 6.11) | `GET /v1/metrics` on all four services (Prometheus text: requests by method, route template and status, latency, a few totals; no names, emails or ids); `scripts/doctor.mjs` (`npm run doctor`: tools, disk, data folders, backup age, settings present or not, every service health and metrics; never prints a value); `backup.mjs` keeps the newest 14 and honours `DATA_ROOT` and `BACKUP_DIR`; `deploy/` with a Caddyfile (metrics and the pipeline not published), systemd units and a backup timer, a Windows Task Scheduler script, an env example and a README | Pytest for each service's metrics, a studio metrics test, contract validator, `scripts/e2e.py` 31 of 31 against the new code, doctor run | Caddy and systemd files were written but not run (neither is installed on the build machine); the Windows task script was not run; a production domain and crash reporting are still open |
| 4 (handout, 6.8) | Studio "Print handout" page for the published chapter (`/classes/{code}/chapters/{id}/handout`): the Preview's own lesson renderer in a print mode, a reading level choice, study guide, glossary, practice questions with an optional answer key, picture descriptions always visible, QR code to the chapter; print CSS; a browser "Save as PDF" gives a tagged PDF | Browser run on a real published chapter: axe clean, tagged PDF produced (structure tree present) | No generated PDF file on the server (the browser makes it); the QR opens the chapter only for a learner who has joined the class; figures were not in the test chapter, so print of a real textbook figure was not looked at |
| Studio additions (2026-12-15, outside the numbered items) | English switch in the chapter preview (lesson text from the stored source; study guide, quiz, flashcards, Q&A and glossary definitions from the draft's optional `english`, written by the pipeline); viewer for the uploaded PDF with page thumbnails and zoom; redesigned "Add your chapter" step with drag and drop; class board shows each chapter once, in its current stage; motion in the welcome page artwork; licence warning and licence checklist item removed | Pipeline and studio tests for the English versions; browser runs on a published chapter and on an 18-page PDF; axe clean on the preview and the open viewer | Quality of the English from the real model is unchecked (tested with the fake provider); no download or search in the viewer |
| Glossary Commons and Class insights redesign (2026-12-16) | Glossary Commons is a working feature: teachers share locked terms with the school, save them, and add them to a chapter as proposed terms; admins mark terms as checked. Class insights redesigned to the reference mockups, with a period filter, CSV export, alerts, quiz answer breakdown, per-chapter progress and review flashcards created from a missed question | Studio tests for sharing, permissions, account deletion, the period filter and the privacy floor on the new numbers; browser run of every control on both pages with axe on the pages and dialogs; phone width | Tested with seeded data, not yet with a real class |

Deferred by the project owner on 2026-12-10, to be done after the whole plan is built: the Gemini smoke test and model-id
check (needs a key), the Lighthouse and real low-end phone baseline (including the 4.5 mind-map timings), and the native Hindi
review of UI strings and the golden chapter.

Known budget miss, **deferred by the project owner on 2026-12-10**: the learner's single JS file is **170 KB gzipped** (ts-fsrs is
about 7 KB of it), over the 150 KB target in 4.4. The build inlines everything into one file for offline use; splitting the map
and review screens into chunks that the service worker precaches is the likely fix when this is picked up again.

---

## 8. Acceptance and quality bars (apply to every phase)

- **Contracts first.** Every new field or endpoint is additive and logged in `contracts/CHANGELOG.md` with a fixture and a test; the validators stay clean.
- **Real E2E stays green.** `scripts/e2e.py` gains steps for each new flow (login, review queue, due cards, share). No phase merges with it red.
- **Accessibility.** axe zero serious/critical (light and dark), keyboard-only run recorded, 44 px targets in the learner and at least 40 px in the studio, no drag-only
  operation, focus never hidden by sticky bars (2.4.11), reduced motion respected.
- **Privacy.** A data map per service; no learner id or question text in logs (tested today; keep the test); no new third-party requests (network log test).
- **Layout and navigation.** Every new page passes the 3b.4 snapshot matrix, has its four states (3a.3), deep-links and survives reload and Back.
- **Performance.** A budget file in each web app; CI fails on a regression against the recorded baseline.
- **Honesty.** Each phase ends with a "verified / not verified" list like the README's.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Free-tier quota or model ids change | Env-var ids, smoke test, provider table, cache everything, pause and resume (built) |
| Poor quality in lower-resource languages | Quality gate per language (6.7); human review is part of the workflow, not optional |
| Teacher accounts add friction for offline schools | Admins hand out temporary passwords (no email needed); students stay signed in for 30 days and downloaded chapters work offline (the shared-token mode was removed on 2026-12-11) |
| Visual editors are hard to make accessible | Tree view is the primary; canvas is secondary; test with a screen reader before shipping |
| Map animation janks on low-end phones | Transforms and opacity only, lazy-load the map code, cap staggered animation, instant mode as fallback; measure on the device lab phone |
| Adaptive layouts multiply the test surface | One size-class source of truth, container queries for components, a fixed snapshot matrix in CI |
| Mobile keyboard and viewport quirks differ by browser | `svh` shells, VisualViewport fallback, real-device checks on Android Chrome and iOS Safari before each release |
| Legal exposure with children's data | Strict-reading defaults, no learner accounts, retention controls |
| Scope creep | Phases have exit criteria; features not in section 6 need a change request |
| Non-commercial model licences (MMS-TTS) | Record licence per model in the manifest; block "redistributable" packs from non-commercial models |

## 10. Decisions needed from the project owner

1. **Studio stack:** keep Next.js with the embedded database (current), or rebuild to the original FastAPI + Vite plan? The plan above assumes *keep*.
2. **Accounts:** ~~accept the passkey + magic link + invite code design (6.2), or stay on a shared token for the demo?~~ Decided 2026-12-11: email and password for teachers and students, admin console, reset by email.
3. **First extra language** after Hindi (Kannada, Tamil or Telugu), and whether a native reviewer is available now.
4. **Commercial or non-commercial?** This decides whether MMS-TTS and some Bhashini terms are usable.

## 11. Sources

- NotebookLM Studio: [Google Labs blog](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-video-overviews-studio-upgrades/), [teachercast](https://teachercast.net/edtech/google-notebook-lm-updates-april-2026/), [aitodo](https://aitodo.co/features/notebooklm-2026-update-explained)
- DPDP and children: [S.S. Rana](https://ssrana.in/articles/schools-coaching-centres-platforms-processing-childrens-data-are-you-compliant/), [Juris Eagle](https://juriseagle.com/insights/dpdp-children-data-educational-institutions), [Wikipedia](https://en.wikipedia.org/wiki/Digital_Personal_Data_Protection_Rules,_2025)
- Spaced repetition: [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs), [awesome-fsrs](https://github.com/open-spaced-repetition/awesome-fsrs)
- AI tutoring evidence: [ACM hints study](https://doi.org/10.1145/3770761.3777327), [Stanford K-12 review](https://scale.stanford.edu/sites/default/files/The%20Evidence%20Base%20on%20AI%20in%20K-12%20Report.pdf)
- Accessibility: [W3C WCAG 2.2 what's new](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/), [React Flow accessibility](https://reactflow.dev/learn/advanced-use/accessibility), [bionic reading, The Conversation](https://theconversation.com/can-bionic-reading-make-you-a-speed-reader-not-so-fast-183905)
- Auth: [SuperTokens](https://supertokens.com/blog/passkeys-vs-passwords-vs-magic-links), [MojoAuth](https://mojoauth.com/blog/open-source-libraries-and-sdks-for-building-passwordless-auth)
- Sync: [PowerSync on CRDTs](https://www.powersync.com/blog/why-cinapse-moved-away-from-crdts-for-sync)
- Indic AI: [Bhashini models](https://dibd-bhashini.gitbook.io/bhashini-apis/available-models-for-usage), [Sarvam pricing](https://docs.sarvam.ai/api-reference-docs/getting-started/pricing), [TechCrunch on Sarvam](https://techcrunch.com/2026/02/18/indian-ai-lab-sarvams-new-models-are-a-major-bet-on-the-viability-of-open-source-ai/), [MMS-TTS licence](https://huggingface.co/facebook/mms-tts/tree/main)
- Comparable products: [Kolibri resources](https://kolibri.readthedocs.io/en/latest/manage/resources.html), [Kolibri Studio](https://www.mintlify.com/learningequality/studio/introduction), [Khan Academy dashboards](https://blog.khanacademy.org/?p=21419)
- Performance: [HTTP Archive Web Almanac 2025](https://almanac.httparchive.org/en/2025/performance), [web.dev PWA checklist](https://web.dev/articles/pwa-checklist)
- NotebookLM mind maps: [Google help](https://support.google.com/notebooklm/answer/16212283?hl=en), [9to5Google](https://9to5google.com/2025/03/27/notebooklm-mind-map/), [XDA](https://www.xda-developers.com/notebooklm-mind-map-scattered-research-made-sense/), [MakeUseOf](https://www.makeuseof.com/notebooklms-mind-map-tool-powerful-tips/), [tenorshare](https://www.tenorshare.ai/ai-tips/notebooklm-mind-map.html), [NotebookLM mobile app (Laptop Mag)](https://www.laptopmag.com/ai/notebooklm-mobile-app-launch)
- Tree motion and rendering: [d3 hierarchy interaction](https://syntagmatic.github.io/d3-power-tools/skills/hierarchy-interaction/SKILL.md), [React Flow expand/collapse](https://v11.reactflow.dev/examples/layout/expand-collapse), [yWorks collapsing subtrees](https://www.yworks.com/pages/collapsing-subtrees-in-diagrams), [ApexTree 2.0](https://apexcharts.com/blog/apextree-2-0-0-release/), [yFiles large graphs](https://docs.yworks.com/yfiles-html/dguide/large_graph_performance/), [W3C APG Tree View](https://w3.org/WAI/ARIA/apg/patterns/treeview), [MDN pinch zoom](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Pinch_zoom_gestures), [MDN touch-action](https://developer.mozilla.org/Web/CSS/touch-action)
- Licences: [xyflow (React Flow)](https://github.com/xyflow/xyflow), [markmap](https://npmjs.com/package/markmap)
- Adaptive layout: [Android window size classes](https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes), [Android canonical layouts](https://developer.android.com/develop/ui/compose/layouts/adaptive/canonical-layouts), [SAP Fiori size classes](https://www.sap.com/design-system/fiori-design-android/v26-4/foundations/adaptive-layout/window-size-classes), [LogRocket container queries 2026](https://blog.logrocket.com/container-queries-2026/), [web.dev container query card](https://web.dev/patterns/layout/container-query-card), [resizable panels write-up](https://www.techinterview.org/post/3233475299/build-resizable-panels-layout-vscode-linear/?format=md), [Dialpad resizable](https://dialtone.dialpad.com/deploy-previews/pr-1331/components/resizable.html), [web.dev viewport units](https://web.dev/blog/viewport-units), [MDN VirtualKeyboard](https://developer.mozilla.org/en-US/docs/Web/API/VirtualKeyboard_API)
- Navigation and transitions: [UI state in the URL](https://dev.to/notsidney/how-and-why-you-should-store-react-ui-state-in-the-url-34pi), [SAP UI5 bookmarkable tabs](https://ui5.sap.com/1.38.63/docs/guide/b8561ff6f4c34c85a91ed06d20814cd3.html), [Chrome View Transitions](https://developer.chrome.com/docs/web-platform/view-transitions), [caniuse cross-document](https://caniuse.com/cross-document-view-transitions), [Google AI Mode case study](https://developer.chrome.com/blog/google-ai-mode-view-transitions-case-study), [React Router view transitions](https://unpkg.com/react-router@8.5.3/docs/how-to/view-transitions.md)
