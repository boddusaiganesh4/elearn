# UI overhaul plan: rebuild the student app to match the mockup

Written 2026-12-25. The new look was approved in the mockup the same day. **Phases 1 to 6 are built. Phase 7 is done except for the real phone** (see section 5).

**The goal:** the real student app (`services/learner`, web and Android) looks, moves and works like the mockup, in light and in dark. What the app
can do, its data and its servers stay the same.

## 0. Read this first: the mockup is the design

**Open the mockup before building any screen, and re-create the UI as it is there.** The mockup decides how everything looks, moves and is arranged. This
plan says where each part goes in the real code, and what to do where the mockup only pretends.

### 0.1 The references

| Reference | What it gives |
|---|---|
| [mockups/index.html](mockups/index.html) | Every student screen, clickable. Double-click it, then pick a name from the list on the left. **Dark**, **Light**, **Text size** and **Offline** are above the list |
| [mockups/css/app.css](mockups/css/app.css) | Exact colours, sizes, spacing, the footer curve, the scenes |
| [mockups/js/motion.js](mockups/js/motion.js) | Exact movement and timing between screens |
| [mockups/js/art.js](mockups/js/art.js), [voice-data.js](mockups/js/voice-data.js) | Drawings and the colours of each subject |
| [mockups/css/type.css](mockups/css/type.css) | The font (Atkinson Hyperlegible Next with a plain zero) |
| [screens-library.js](mockups/js/screens-library.js), [screens-chapter.js](mockups/js/screens-chapter.js), [screens-practice.js](mockups/js/screens-practice.js), [screens-original.js](mockups/js/screens-original.js), [screens-ask.js](mockups/js/screens-ask.js), [screens-chat.js](mockups/js/screens-chat.js), [screens-you.js](mockups/js/screens-you.js) | What is on each screen, and its words |
| [mockups/js/core.js](mockups/js/core.js), [library.js](mockups/js/library.js) | How Back, the tabs and "the chapter being studied" behave |
| [mockups/README.md](mockups/README.md) | What in the mockup is made up |

The new mockup files are **not committed yet**. Commit them before building starts, so the reference cannot be lost. `mockups/book/` (textbook pictures) and
`TestBook.pdf` must never be committed, because the repository is public.

### 0.2 Which mockup screen is which part

All code paths are inside `services/learner/src`.

| Name in the mockup's list | Real code | Phase |
|---|---|---|
| **Home to chapter (new look)** | | |
| Home | `routes/Home.tsx` | 3 |
| Subjects; Another class: Science Club | New `routes/Subjects.tsx`, replaces `routes/Class.tsx` | 3 |
| Science: chapters; Mathematics: no chapters yet; English; Hindi; Social Science; Biology | `routes/Subject.tsx`, takes over `routes/Textbook.tsx` | 3 |
| Chapter 4: download, your path | `routes/Chapter.tsx`, `components/Learn.tsx`, `ChapterPath.tsx` | 4 |
| Join a class | Not built: teachers add students (decided, section 7) | – |
| **6.1 Home and chapter card** (all card states, Card menu, Loading, Not in a class yet) | `routes/Home.tsx`, `ChapterCard.tsx`, `ChapterMenu.tsx` | 3 |
| **6.2 Learn** (your path, tips, samples, about) | `Learn.tsx`, `ChapterPath.tsx`, `ChapterAbout.tsx`, `study/Previews.tsx` | 4 |
| **6.3 Read**, **6.8 Chapter language**, **4.5 The textbook's pages** | `Reader.tsx`, `LanguagePicker.tsx`, `pages.tsx`, `study/PagesViewer.tsx` | 4 |
| **6.4 Audio** (small and full player) | `audio/AudioProvider.tsx` and `Reader.tsx` | 4 |
| **6.5 to 6.7** (Words, Summary, Listen mode, Ask by voice) | `study/Words.tsx`, `Summary.tsx`, `Voice.tsx` | 5 |
| **7 Practice** (flashcards, quiz, daily review) | `study/Cards.tsx`, `Quiz.tsx`, `Ratings.tsx`, `PracticeFrame.tsx`, `routes/Review.tsx` | 5 |
| **7.5 Mind map** | `study/MapPage.tsx`, `MindCanvas.tsx` | 5 |
| **8 Ask and teacher** | `Ask.tsx`, `TeacherChat.tsx` | 6 |
| **9 Progress and You** | `routes/Progress.tsx`, `routes/Settings.tsx` | 6 |
| **Sign in (new look)** | `routes/Login.tsx`, `Fingerprint.tsx` | 6 |
| **Voice bubble**, **Audio lesson**, **Voice home** | Already in the app (`voice/`). Only the bubble's place in the footer changes | 2 |
| **4.4 Teacher's website** | Already built. **Do not touch it in this work** | – |

### 0.3 How to build from it

1. **Match it closely:** layout, colours, spacing, words, drawings and movement. Compare the app and the mockup side by side, in light and dark.
2. **Every control must work.** Nothing is there only for show. If the app cannot do something, leave the control out (section 0.4).
3. **Do not copy the mockup's code.** It draws the whole screen again as text on every tap. Rebuild it in React with the app's own parts. Values, drawings
   and icon shapes may be copied exactly.
4. **Keep what already works:** downloads, checks, offline use, progress, reviews, the outbox, addresses and screen reader words.
5. A screen is finished only with its loading, empty, offline and error states, the largest text, high contrast, calm mode and both themes.
6. Where the mockup and this plan disagree, ask.

### 0.4 What the mockup pretends

| In the mockup | In the real app |
|---|---|
| Kabir Singh, "Good afternoon", 4 December | The student's own name, the time of day and today's date |
| Fixed numbers (32 minutes, 3 days, quiz scores) | The stored numbers (`lib/stats.ts`, `lib/progress.ts`). With none yet, show the empty state, never a sample |
| Sign-in accepts anything; Google and Microsoft do nothing | The real sign-in, as today. Forgot password and temporary passwords keep working |
| "Join a class" and "Enter class code" | Not in the app: the teacher adds students. Say "Ask your teacher to add you to a class" |
| Change password, save a copy, load a copy only show a message | The working versions in `routes/Settings.tsx` |
| "Message" the teacher from a subject with no chapters | A question always belongs to a downloaded chapter, so the button shows only when there is one |
| Two chapters with their sizes typed in | The real list of downloaded chapters and their real sizes |
| Theme buttons above the list, the phone frame, status bar and Android buttons | Not part of the app |

### 0.5 What the app has and the mockup does not show

These must not disappear by accident.

| In the app today | What to do |
|---|---|
| Tablet and computer layouts (two and three panes) | Keep the layouts; give them the new colours, font and parts (section 4.4) |
| Imported chapters | A short "Imported" list at the end of Subjects |
| Class code with a copy button | Move it to You → Account → Classes |
| Chapters on a textbook's list that are not published | "N more chapters" at the end of the subject, closed at first, as in the mockup |
| Update banner, fingerprint offer, privacy page | Keep; restyle as sheets and banners |
| "Share your progress?" question and its setting | *Decided 2026-12-25:* removed. Progress is never sent |
| Line length setting | Keep in You → Reading; show it only on wide screens |

## 1. The plan in one minute

- **One world:** every subject has its own colour and drawing. Home, a subject and a chapter open on a small scene of sky, drawing and waves: day in light, night in dark.
- **Fewer steps:** Home → Subject → Chapter. The separate class page and textbook page go away.
- **One clear next step:** one gold button on Home and on the chapter page.
- **A footer that wraps the voice bubble:** Home · Subjects · bubble · Progress · You. Inside a chapter: Home · Chapter · bubble · Read · Ask.
- **Calm where students read:** reading, quiz and chat stay plain. Drawings are for finding your way.
- **Movement that explains:** a card opens into its page, and Back folds it up again. It can be switched off.
- **Everything about the student in one place:** You, with short settings pages, now including Light, Dark or Same as the phone.

Seven phases. After each one the app still works and can be shown.

## 2. What is already decided

1. The look in the mockup is approved. The bubble keeps its white rim and yellow wave.
2. Voice stays in English only, with recordings only for "Exploring Magnets". This work does not change what the voice says or does.
3. The teacher website keeps its look.
4. No change to servers, chapter files or how data leaves the phone.
5. All drawings are original. No characters or pictures from other companies.
6. No heavy new library. The app's code is already over its size limit (170 KB against 150 KB; fixing that comes later), so it must not grow much (section 5).

## 3. How it must behave

### 3.1 What Home shows

- The top of Home is **the chapter being studied**: the downloaded chapter opened or downloaded last (`lastOpenedAt` and `installedAt` are already stored). An update to an old chapter does not count as a download.
- **Only looking** at a chapter that is not on the phone changes nothing. It stays "New" under Today.
- If that chapter is deleted from the phone, Home goes back to the one before it.
- **Today** lists a new chapter from the teacher, a teacher's reply, and the daily review. A row appears only when there is something to do, and the count beside the heading is right ("1 thing to do").

### 3.2 Back

| Where the student is | Back goes to |
|---|---|
| A sheet is open, or a sentence is picked | Closes that first |
| The voice screens | One step back inside voice, as today |
| Subjects, Progress, You | Home |
| Read or Ask in a chapter | The chapter page, then where the chapter was opened from |
| Any other page | The page before it |
| Home | Leaves the app (Android) |
| Just signed in or just signed out | Stays there; the old screens cannot be reached |

- Changing tabs never makes a long trail of steps.
- "Open in the chapter" and "See every place it is used" keep the page the student came from.
- The arrow on the screen, the Android button and the browser's Back do the same.
- Every page still has its own address, and reloading stays on it.

### 3.3 The footer and the bubble

- The bubble sits in the middle of the footer, and the footer rises in a soft curve around it.
- Drag the bubble away and the curve goes flat. Drop it near its place and it goes back.
- Screens for one task (flashcards, quiz, words, mind map, listen mode, full player, chat, original page) have no footer. There the bubble is small, in the top corner.
- Nothing may be hidden behind the footer or the bubble: the last line of every page can be scrolled above them.

### 3.4 Look values

The full list is at the top of [mockups/css/app.css](mockups/css/app.css). The main ones:

| | Light | Dark |
|---|---|---|
| Page / card / raised | `#f1f4fc` / `#ffffff` / `#ffffff` | `#070d20` / `#121b38` / `#1a2547` |
| Text / quiet text / line | `#0c1638` / `#465077` / `#d5dcef` | `#eff3ff` / `#aebbe0` / `#2a3764` |
| Button / link | `#1f4fd8` / `#1b45c4` | `#3b66ee` / `#a3bdff` |
| Right / careful / wrong | `#0a6b3d` / `#7d4300` / `#b3261e` | `#79e3a6` / `#ffd079` / `#ffb4ab` |
| Scene colours | The subject's own | The same, mixed with 34% night |

| Subject | Sky | Sea | Light | Gold | Drawing |
|---|---|---|---|---|---|
| Science | `#0b7d63` | `#04382d` | `#a9f0d4` | `#ffd257` | flask |
| Mathematics | `#2b5be0` | `#0c1d5e` | `#c3d4ff` | `#ff9d6b` | solids |
| Social Science | `#b04c0b` | `#4b1d03` | `#ffd6ad` | `#7fe0ef` | globe |
| English | `#bf2c59` | `#520a27` | `#ffc9d8` | `#ffd36b` | book |
| Hindi and other Indian languages | `#6d3fc4` | `#28105a` | `#dccbff` | `#ffc2dd` | lotus |
| Biology | `#0c6f8f` | `#04303f` | `#a8e6ff` | `#ffd257` | leaf |
| Anything else, and pages of the app itself | `#1f4fd8` | `#0b1d5c` | `#b9ceff` | `#ffd257` | book |

- **Font:** Atkinson Hyperlegible Next, with Noto Sans for Hindi and signs it does not have. Made by the Braille Institute for people with low vision.
- **Sizes:** things to tap at least 48 px, main button at least 52 px, no text under 13 px. Round corners 24 px.
- **Text settings:** 16, 18 (normal), 21 and 26 px. The mockup's largest is 24; keep the app's 26, because students with low vision may already use it.
- **High contrast:** plain black and white, thicker lines, scenes plain black.
- **Footer:** corners 28 px; curve 148 × 31 px with the shape in `.tabs::before`; bubble 66 px with its centre 15 px below the footer's straight top edge; it goes back when dropped within 90 px.

### 3.5 Movement values

| What happens | How long |
|---|---|
| A card opens into its page / Back folds it up | 440 ms / 380 ms |
| The drawing travels to its new place | 480 ms |
| Changing tabs | Old page out in 100 ms, new page in over 260 ms |
| A sheet comes up / goes down | 420 ms / 230 ms |
| An answered flashcard leaves to its side | 380 ms |
| Quiz options appear one after another | 360 ms each, 35 ms apart |
| Numbers count up | 800 ms |

- Easing: `cubic-bezier(.2,0,0,1)` for pages, `cubic-bezier(.2,.9,.25,1)` for things arriving.
- Only position, size, clipping and see-through change, so it stays smooth on cheap phones.
- **Calm mode or the phone's "remove animations" turns all of it off**, including the waves and the slow rocking of the drawings.
- A tap during a movement is never lost: the movement ends at once and the tap counts.

## 4. Changes in the code

Paths are inside `services/learner` unless they start from the root.

### 4.1 The base (phase 1): built

What was planned is in the table. Built differently, or earlier than planned:

- `lib/look.ts` **replaces** `voice/art.ts` and `lib/classTheme.ts`, which are gone. The language function from `classTheme.ts` is `languageIn` in `lib/chapterLanguage.ts`.
- The theme is set by a few lines inside `index.html`, not in `main.tsx`, so it is right before the app's code has even loaded. `lib/theme.ts` does the rest.
- The settings page **Appearance** (`#/settings/look`) already exists. High contrast and Calm mode moved there from Reading comfort.
- Sign-in already has the scene from the mockup. The rest of it came in phase 6.
- `Scene.tsx` has two parts: `Scene` (sky, drawing, waves) and `Thumb` (the small drawing of a subject). Lists use `Thumb` now; `Scene` is only on sign-in until phases 3 and 4.

| File | Change |
|---|---|
| New `src/styles/look.css` | The new colours, sizes and corners for the student app, for light, dark and high contrast. Loaded after `tokens.css` |
| [design/tokens.css](design/tokens.css) | **Do not change.** The teacher website uses the same file. Changing it would redesign the teacher website |
| New `src/fonts/` | The font as a normal `.woff2` file (about 34 KB) taken from the mockup's `type.css`, with its licence text (SIL Open Font License 1.1). `src/fonts.ts` loads it. Remove Noto Sans Latin (about 32 KB) once all signs are checked; keep Noto Sans Devanagari |
| New `src/lib/look.ts` | One table of subject colours and drawings for the whole app, from section 3.4. `voice/art.ts` uses it too, so the bubble and the pages always agree (its extra colour `alt` stays). Adds the lotus, leaf and notes drawings. Replaces the colours in `lib/classTheme.ts` |
| New `src/components/Scene.tsx` | Sky, drawing, waves and sea. Used by Home, Subject, Chapter, Progress and Sign in |
| `db/db.ts`, `App.tsx` | New setting `theme`: phone, light or dark. Written on the page as `data-theme` |
| `main.tsx` | Sets the theme before the first drawing, from a small copy in `localStorage`, so a dark phone never flashes white |
| `lib/systemBars.ts` | Follows the chosen theme, not only the phone's. Light icons over a scene; the right ones again after scrolling past it |
| `index.html`, `vite.config.ts` | The new background colours for the browser bar and the start screen |
| `components/Icon.tsx` | The new icons from `art.js` and `icons.js` |

### 4.2 Moving around (phase 2): built

Built differently, or worth knowing for the next phases:

- `components/Footer.tsx` is one bar (`.footbar`) for both footers; `.appnav` and `.tabbar` are gone. Its height and the room above it are the CSS values `--foot`, `--bar-at`, `--bar-room` and `--player` in `app.css`. A new bar at the bottom of a page must use them.
- `<Dock small />` marks the bubble's place in the top corner. **Every new page without a footer needs one.**
- Each history entry holds the addresses underneath it (`history.state.trail`). Use `go`, `goBack`, `goMain`, `openTab` and `stepTo` from `state/router.ts`, never `history` directly.
- For a drawing that travels between two pages, give both the same `share` on `Thumb`. The card that was tapped opens by itself.
- `routes/Subjects.tsx` replaces `routes/Class.tsx`.
- **You** already has its new name, and its **Help** page is built. The rest of You came in phase 6.
- With a sentence picked in Read, the arrow and the Android button let it go first. In a web browser the browser's own Back button leaves the page.
- The tests are in `e2e/moving.spec.ts`. Run at most two at a time (`--workers=2`), because the small test server drops sign-ins when more come at once.

| File | Change |
|---|---|
| `state/router.ts` | New `#/subjects` and `#/subjects/<class>`, and settings pages `look` and `help`. Old addresses (`#/class/…`, `#/book/…`) open the matching new page. The Back rules of 3.2 |
| `lib/backButton.ts` | Subjects also goes back to Home |
| `App.tsx` | The new footer (`.appnav`) with a gap for the bubble; no separate top bar on phones |
| `routes/Chapter.tsx` | The chapter footer (`.tabbar`): Home · Chapter · bubble · Read · Ask |
| `voice/scene.ts` | The bubble's normal place is in the footer's gap instead of above the bar; 66 px there, 46 px in the top corner on one-task screens; tells the page when it is away, so the curve goes flat. A place chosen earlier by the student is kept |
| New `src/lib/motion.ts` | The movements of 3.5, with the browser's own View Transitions, which the router already uses. Phones without them change pages with no movement |

### 4.3 The screens (phases 3 to 6)

- `styles/app.css` (1,247 lines) is replaced part by part. When a screen is done, delete its old rules in the same phase, so two looks never live side by side.
- New words go into **both** `i18n/en.json` and `i18n/hi.json`, because the app itself can be used in either language. This does not touch voice.
- Settings stays at the address `#/settings`, but is called **You**. Pages: Appearance, Reading, Study and practice, Language and audio, Storage, Privacy and data, Account, Help.
- **A chapter that is not downloaded gets its own page** with its size and a Download button. Today the download starts from the list. Opening that page must not count as studying (3.1).
- A subject with several textbooks shows a switch at the top, as in the mockup.
- Storage lists only what is on the phone, and the bin deletes the chapter it stands beside.
- Send with an empty box says "Write your question first".

#### Phase 3 (Home, Subjects, a subject): built

Built differently, or worth knowing for the next phases:

- The styles are in `styles/library.css`. The old rules of these screens are gone from `app.css`.
- `<OverBar>` is the bar over a scene: see-through, then the subject's colour while the scene moves under it, then a plain bar. Give it the `subject` of the scene. On wide screens the app's own bar is above it.
- `<ChapterNow>` is the one gold button with the four steps, on Home and on the page of a chapter that is not downloaded. Use it on the chapter page in phase 4 too.
- **The page of a chapter that is not downloaded** (`routes/ChapterGet.tsx`) was planned for later but is built, because the cards now lead to it.
- The textbooks of a subject are a switch on the subject's page. `#/book/<class>/<book>` opens the same page at that textbook. `routes/Textbook.tsx` is gone. A chapter of a second textbook therefore takes three taps from Home, unless it is new: then it is one tap, under Today.
- Home's chapter is the one on the phone that was opened or downloaded last. An update keeps the old download date, so it does not change Home. With nothing downloaded, the newest chapter from a teacher is offered.
- The class codes moved from the class cards to You, Account.
- `e2e/school.ts` makes a student with five subjects, two textbooks and a second class. The tests are in `e2e/library.spec.ts`.
- **Size:** 9.7 of the 10 KB are used. Phases 4 to 6 must remove about as much old code as they add.

#### Phase 4 (chapter page, Read, language, the book's pages, audio players): built

Built differently, or worth knowing for the next phases:

- The styles are in `styles/chapter.css`: panels, list rows, the path, Read, the book's pages and both players. The old rules of these screens are gone from `app.css`.
- **Shared parts to use in phases 5 and 6:** `Rows.tsx` (a list row, a switch, a choice from a list, a small choice), `WordSheet.tsx` (one word with its meaning, Listen and Save), `ChapterScene.tsx` (the top of a chapter).
- `<Dialog>` has three forms: a box, a sheet from the bottom, and `room`, a full page in the subject's colours. A panel can open another panel; the keyboard goes back to the first button at the end.
- The chapter page has one "Listen" tile, and it opens Listen mode, as in the mockup. The normal player starts from the play button in Read.
- Read goes by the pages of the book when the chapter has them ("Page 1 of 3"), and by parts when it does not. The Read step counts the same way. A page the teacher left out counts when everything else was read.
- The book's pages are one long page. Pictures far from the screen are let go, to save memory.
- When a chapter has recordings that are not on the phone, the small player offers them with their size.
- Tools that only show a sample are in one closed row, "Coming later".
- **Tailwind:** only its reset is loaded now (`src/index.css`). It made rules out of ordinary words in the code. Do not use its class names.
- The tests are in `e2e/reading.spec.ts`.
- **Size:** 9.99 of the 10 KB (10,240 bytes) are used. Phase 5 has no room left: it must remove at least as much as it adds. The old practice, word and summary rules in `app.css` are the place to start.

#### Phase 5 (flashcards, quiz, daily review, mind map, words, summary, Listen mode): built

Built differently, or worth knowing for the next phases:

- The styles are in `styles/practice.css`. The old rules of these screens are gone from `app.css`.
- **One page for one task:** `<PracticeFrame>` is the page of flashcards, the quiz, daily review and Listen mode. `room="deep"` fills it with the subject's colours; `room="quiz"` colours only the top.
- `study/practice.tsx` has the parts they share: the card that turns, the question with its answers, the hint, the result at the bottom and the score with its ring (`Ring.tsx`).
- The back of a card is not in the page until the student asks for it, and the right answer of a question is not marked before it is checked.
- At the end of the daily review, "Back to home" always goes to Home; the cross goes back to where the review was opened.
- Listen mode asks and answers in a panel: it shows what the phone heard before the question is sent. Without a microphone the student types.
- The mind map has a list and a picture. On a phone it opens as the list. The percent button is gone; "See all" does its work.
- A panel with a folded part gave the keyboard to a link inside that part, so Escape did nothing. Fixed in `Dialog.tsx` for all panels.
- The tests are in `e2e/practice.spec.ts`.
- **Sign-in:** when a request for the student's classes failed for a moment, the app said "You are not in a class yet". It now asks once more (`onceMore` in `api/http.ts`). If both tries fail the words are still wrong: phase 6 should show a "no connection" message there.
- **Size:** the build now uses `terser`, which packs the same code about 9 KB smaller. With it, 1.8 of the 10 KB are used. Packed the old way it would be 11.1 KB, a little over the limit, so phase 6 should still remove about as much as it adds.

#### Phase 6 (Ask, teacher chat, Progress, You, sign-in, fingerprint): built

Built differently, or worth knowing for the next phase:

- The styles are in `styles/ask.css` and `styles/you.css`. The old rules of these screens are gone from `app.css`.
- **Study progress never leaves the phone** (decided 2026-12-25). The "Share your progress?" question and the setting are gone. The app sends only two things to the teacher, each after the student agrees: a question, and a mark on a sentence (`SENT` in `sync/outbox.ts`). Progress an older version had queued is thrown away. The teacher website keeps its pages, but those about quiz results, cards and active students get nothing new from the app.
- The app still tells the school's server which chapters are downloaded, with the student's account. The teacher sees how many students have them.
- Progress counts this week from Monday to Sunday. The number of minutes is the time spent learning; listening inside a chapter is part of it.
- Deleting a chapter in Storage keeps its progress. "Erase my progress" keeps the chapters. "Erase everything on this phone" does both and signs out.
- "Shorter gaps between reviews" keeps its true meaning; the mockup calls that place "Short sessions".
- **Left out:** "Download on Wi-Fi only", because the app cannot do it yet.
- When the classes cannot be fetched, the app says "No connection" with "Try again", not "You are not in a class yet".
- `<Dialog low>` is a sheet the app opens by itself (the fingerprint question). It adds no step to Back.
- The tests are in `e2e/you.spec.ts`. The fingerprint screen can only be tried on a real phone.
- **Size:** 285,173 bytes, less than before phase 6.

#### Phase 7 (clean up): done, except for the real phone

- Removed: styles, words and small parts that nothing used, and two helper libraries (`clsx`, `tailwind-merge`).
- New test, `e2e/sizes.spec.ts`: every page at the four phone sizes of section 6, with normal and largest text. Nothing is wider than the screen and no words are cut off.
- Fixed on the way: a panel kept the keyboard only until something inside it was switched off (the password form); "You are not in a class yet" showed for a moment while the classes were still on their way (now "Getting your classes…"); the box beside "Show password" touched its words; the mind map undid a zoom made in the first moment after opening or closing topics.
- The pictures in `screenshots/` are now taken when nothing on the page moves any more.
- The teacher website is the same as on `main`, except for four sentences on Class insights that still said learners share their progress.
- **Size:** 285,140 bytes; the limit is 295,028.
- **Still open: the real phone.** Everything in the last list of section 6: movement, the status bar, Android Back, TalkBack, the fingerprint, the voice bubble, Voice home and one whole audio lesson.

### 4.4 Tablets and computers

The mockup shows a phone only. On wider screens:

- Keep the two and three panes, their sizes and the keyboard use.
- Home · Subjects · Progress · You move to the top bar. No footer and no curve; the bubble stays at the bottom right, as today.
- Scenes keep a sensible height, and the page keeps its reading width. Subject cards sit three or four in a row.
- Home on a computer: the chapter on the left, Today and This week beside it, and the subjects below. On a tablet it is one column.
- In a chapter, the full player and the panels are boxes in the middle, and the small player stands under the panes.
- Practice stands in the Learn pane as a card with round corners. Daily review is in the middle of the window, and the mind map uses all of it.
- Built in phases 3 to 5. **Nobody has approved these yet**: they are not in the mockup.

### 4.5 Traps

1. **Blue text in dark.** The app writes links with `--primary` (about 30 places). The new dark `--primary` is a button colour and is too dark for text. Links must use the new `--link`.
2. **Light chosen on a dark phone.** `tokens.css` turns dark with the phone, so `look.css` must set **every** colour for both themes. Two rules in `app.css` also follow the phone directly and must change.
3. **View Transitions freeze the page as a picture.** Give the bubble its own name so it keeps moving, name only the one drawing that travels, and end the movement when the student taps.
4. **`scene.ts` finds the app's bars by class name** (its `BARS` list). A renamed bar would let the bubble cover buttons.
5. **Two small texts are slightly too faint** in light at the largest size: the date on Home (4.45) and "Science, chapter 4" (4.18). The limit is 4.5. Make them brighter in the app.
6. **Waves use battery.** Stop them when the scene is out of view or the app is in the background.
7. **Voice home students** start on the big bubble. The normal screens must still lead back to it.

## 5. Build order

Work on the branch `ui-overhaul`. After every phase: run the checks in section 6, compare with the mockup in both themes, and show the result.

| Phase | What | Done when |
|---|---|---|
| 0 | Commit the mockup. Take pictures of every screen of today's app and note its size | The reference is safe and there is a "before" |
| 1 (built 2026-12-25) | The base: colours, theme choice, font, drawings, scene, buttons, lists, sheets | The old screens work in the new colours, light and dark. The teacher website is unchanged |
| 2 (built 2026-12-25) | Moving around: addresses, Back, both footers, the curve, the bubble's place, page movement | Every row of the table in 3.2 is tested. Bubble: tap, drag away, put back |
| 3 (built 2026-12-25) | Home, Subjects, Subject, chapter cards, and the wide layouts | From Home to any chapter in two taps. All card states match "6.1" in the mockup |
| 4 (built 2026-12-25) | Chapter page, Read, language, original pages, audio players | A whole chapter can be read and heard offline |
| 5 (built 2026-12-25) | Flashcards, quiz, daily review, mind map, words, summary, listen mode | Each can be finished to its result screen, and progress is saved as before |
| 6 (built 2026-12-25) | Ask, teacher chat, Progress, You and its pages, sign-in, fingerprint | Every setting works and is still there after a restart |
| 7 (real phone still open) | Clean up: old styles and unused parts removed, all checks again, the real phone, new pictures | Section 6 passes completely |

**Size rule:** the app's code and styles together may grow by at most 10 KB (compressed) over phase 0. The font may add about 2 KB once Noto Sans Latin is gone.

## 6. How we know it works

**Checks by computer**

- `npm run typecheck`, `npm test`, `npm run test:e2e` and `npm run build` in `services/learner`. Run the servers with the fake AI, so no Gemini key is used.
- Tests that must be rewritten because the app really changes: addresses and Back, the Today card, settings on a phone, layouts. Change what they look for, not how strict they are.
- New tests: every row of the Back table; the Home rule (look only, download, delete); theme choice after a restart; the bubble's place; old addresses.
- The accessibility test on every page, in light **and** dark, with no serious problem.
- No sideways scrolling and nothing cut off at 360 × 740, 360 × 800, 412 × 915 and 452 × 985, with normal and largest text.
- Nothing hidden behind the footer or bubble, on every screen that has them.
- The teacher website looks the same before and after.

**Checks by eye**

- Every name in table 0.2 side by side with the mockup, in both themes.
- High contrast, calm mode, offline, a chapter in Hindi, a student with no class, and a student with nothing downloaded.

**On the real phone** (not an emulator)

- Movement is smooth, the status bar icons can be read, the Android Back button and gesture follow 3.2, and the footer clears the phone's own buttons.
- TalkBack reads every screen in a sensible order. Drawings and waves are silent.
- Fingerprint, voice bubble, Voice home and one whole audio lesson still work.

## 7. Questions for you

1. **Join a class with a code.** *Decided 2026-12-25: no.* Teachers add students. The mockup's "Join a class" screen and its buttons are not built.
2. **Tablets and computers.** Built in phases 3 to 5 as in 4.4. Are the pictures all right, or should something change?

## 8. Risks

| Risk | What we do |
|---|---|
| The new look breaks something that works | Small phases, all tests after each, and the old look stays on `main` until phase 7 |
| It feels slow on a cheap phone | Only light movement, waves stop when unseen, and tests on the real phone from phase 2 |
| The app grows too big | The size rule in section 5, measured after each phase |
| It drifts away from the mockup | Side-by-side comparison is part of "done" for every phase |
| Students cannot find old things | The words stay the same where possible, and Help explains the new places |

## 9. Sources behind the design

- Clear, larger key buttons are found faster: [Google, Material 3 Expressive research](https://design.google/library/expressive-material-design-google-research)
- Short movement, 100 to 500 ms: [Nielsen Norman Group](https://nngroup.com/articles/animation-duration)
- Teenagers want clean, quick pages, not childish ones: [Nielsen Norman Group](https://nngroup.com/articles/usability-of-websites-for-teenagers)
- Three to five places in a bottom bar: [Smashing Magazine](https://smashingmagazine.com/2016/11/the-golden-rules-of-mobile-navigation-design)
- Dark themes: [Material Design](https://m2.material.io/design/color/dark-theme)
- Why reading pages stay plain: [Seductive details](https://en.wikipedia.org/wiki/Seductive_details)
- Page movement in the browser: [View Transitions, Chrome](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/same-document-transitions)
