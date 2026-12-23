# eLearn student app: UI plan for everything after a chapter is downloaded

Written 2026-12-22. Status: **plan only, no app code has been changed.**

This plan is based on testing the app on the Motorola Edge 70 Pro, reading the code behind each screen, and looking at how well-known learning apps
handle the same screens. It covers the downloaded chapter card, reading, listening, asking, the teacher, flashcards, quiz, mind map, words, summary,
English help, voice mode, review and progress. Sign-in, accounts and security are left for later, as you asked (list in section 13).

Added the same day, at your request: a **chapter language** choice (section 6.8), with English as the default. All examples below are in English.

**Rule for this plan: no feature is removed.** Section 4 shows where every current feature goes.

---

## 1. The short version

The features work, but the app shows all of them at once and never tells the student what to do next. Four changes fix most of that:

1. **One clear path per chapter:** Read → Mind map → Flashcards → Quiz. Nothing is locked, and one big button always says what is next.
2. **One practice screen** shared by flashcards, quiz and daily review: progress at the top, one task in the middle, one main button at the bottom.
3. **A quiet reading page.** The text starts near the top. Actions appear when the student taps a sentence, not under every paragraph.
4. **"My teacher" is a chat,** like any messaging app. Each message shows whether it was sent, and each reply quotes the question it answers.

Two new features come with the redesign:

- The student **chooses the language of the chapter**, starting in English (section 6.8).
- Chapters are found by **class → subject → textbook → chapter** (section 4.3), and the teacher adds a textbook chapter from a PDF and publishes it (section 4.4).
  Unlike the rest of this plan, this needs server changes.
- A chapter is explained **page by page**, and every part opens the **original textbook page** (section 4.5).

Suggested order: fix what is broken, then navigation, reading, practice, ask and teacher, mind map, and finally home and progress (section 11).

---

## 2. What is wrong today

### 2.1 Why students get confused

| # | What the student meets | Why it confuses |
|---|---|---|
| 1 | The Study tab shows 11 equal boxes, 3 of them "Coming soon" samples | No starting point, no order, no sign of what is finished |
| 2 | About half of the first reading screen is title, Version, Licence, level switch, Listen, "Go to the start" and Compare | The chapter itself starts halfway down |
| 3 | A headphone and a "⋯" button under every paragraph and every heading | Clutter on every line, and the text is spread far apart |
| 4 | Tapping a sentence immediately plays sound | Surprising in a classroom; the student may only want to select it |
| 5 | Ask opens with a long summary, then up to 5 suggestions, then a drop-down; the chat comes last | The question box is below the fold |
| 6 | Blue circles "1 2 3 4" with no words | Nothing says they open the chapter paragraph that supports the answer |
| 7 | Flashcards need a small "Show answer" button (tapping the card does nothing), then a choice of Again, Hard, Good, Easy | Four similar choices with times such as "6 minutes" are hard to judge |
| 8 | The quiz ends with only "You got 2 of 6 right" | No list of mistakes and no way to practise only those |
| 9 | The full mind map shrinks to 59% on the phone, under two rows of buttons that run off the screen | The words are too small to read |
| 10 | Words such as "Version 1", "Licence", "chapter pack", "Level 0", "Preview", "Review: 10 New: 10" | These are words for the people who built the app, not for students |

### 2.2 Bugs in this part of the app

**Phone** = seen on the phone. **Code** = found by reading the code, still to be reproduced.

| # | Problem | Evidence | Fix |
|---|---|---|---|
| B1 | "Share chapter" says the file was saved, but no file is created | Phone | Save and share through Android's own share sheet; show success only after it really worked |
| B2 | "Save progress file" says saved, but nothing is saved. A student could lose their work | Phone | Same |
| B3 | Mind map "Save picture" does nothing and says nothing | Phone | Same |
| B4 | "Speak" and "Ask by voice" do nothing | Phone. The app has no microphone permission | Add Android speech input with a permission request. Until then, hide the button |
| B5 | "Read the quiz aloud" says there is no voice | Phone. The app's web view has no speech engine | Use Android's text-to-speech |
| B6 | Light mode: the time, battery and Android buttons are white on white | Phone | Set the system bar style from the theme |
| B7 | The bottom of the mind map sits under Android's buttons | Phone. The map area has no bottom safe space | Add the safe-area space |
| B8 | Back with a map topic open leaves the whole map | Phone. The topic panel is not treated as a dialog by [backButton.ts](services/learner/src/lib/backButton.ts) | Back closes the panel first |
| B9 | "% completed" is only the last scroll position: it went from 100% to 20% after scrolling up | Phone, [Home.tsx](services/learner/src/routes/Home.tsx) | Count the paragraphs that were read; never go down |
| B10 | Leaving the quiz to "Look here in the chapter" restarts it at question 1 | Code. The position lives only on the [Quiz.tsx](services/learner/src/components/study/Quiz.tsx) screen | Show the paragraph in a panel over the quiz, and save the position |
| B11 | The "new reply" dot on Ask can disappear before the reply is read | Code. Ask stays loaded behind the other tabs, and [Ask.tsx](services/learner/src/components/Ask.tsx) marks replies as seen whenever it is loaded | Mark as seen only when the thread is on the screen |
| B12 | Teacher replies show without the student's question, and in every chapter | Phone (no question shown) and code (no chapter filter) | Store sent questions on the phone and join them with replies |
| B13 | If a teacher corrects a reply, the student keeps the old one | Code. [outbox.ts](services/learner/src/sync/outbox.ts) skips a reply it already has | Update it and mark it as new |
| B14 | "This is confusing" thanks the student and says the note was saved even when sharing is off, when nothing is stored or sent | Code. `recordEvent` returns nothing in that case | Ask to send this one note, or say honestly that sharing is off |
| B15 | The conversation disappears after leaving the chapter | Phone | Save it and show it again. Tutor answers are already stored on the phone |
| B16 | "Ask about this" cuts the paragraph in the middle of a word | Phone. Cut at 120 characters in [Reader.tsx](services/learner/src/components/Reader.tsx) | Send the whole sentence and show it as a quote |
| B17 | "Copy link" copies a `https://localhost/...` address | Phone | Share the text and chapter name until a public web address exists |
| B18 | Quiz hints show inside codes such as "p002" | Phone | Replace the code with "this part of the chapter", and stop the content pipeline writing codes |
| B19 | A chapter says "the reaction is shown below" but there is no equation | Phone. The equation is missing from the chapter content | Pipeline check: warn the teacher before publishing |
| B20 | Sample text such as "[hi] none of these 1" can be published as quiz content | Phone | Block publishing when sample text is found |
| B21 | Audio button icons are off-centre | Phone | Centre them in the new player |
| B22 | High contrast: the selected tab looks almost like the others | Phone | Use a filled or underlined selected state |

---

## 3. What strong learning apps do, and what we take from it

Links are in section 14. "Page read" means the page itself was opened. "Search result" means only the search summary was seen, so treat it as weaker.

| Product or study | What it does | What we use | Evidence |
|---|---|---|---|
| Duolingo | One path so learners know each next step; practice built into the path; finished steps can be reopened | The four-step chapter path | Page read |
| Khan Academy | Guided next steps, and progress that visibly adds up | One "next" button and progress that never goes backwards | Page read |
| Brilliant (design studio's case study) | A path that gives direction but keeps free choice; encouragement when a learner struggles | Nothing locked; kind feedback after a wrong answer | Page read |
| Brilliant (independent teardown) | One step per screen, a progress bar, one main button that stays in the same place | The shared practice screen | Search result |
| NotebookLM app | Full-screen cards, tap to show the answer; quiz with an optional hint and an explanation for right and wrong answers | Tap to flip; explanation after every answer | Page read (news report) |
| Quizlet | Swipe right for "know", left for "still learning" | Two simple choices, by swipe or button | Search result |
| MindNode and XMind | A readable list view on phones; focus on one topic at a time | List first on phones, one branch at a time | Search result |
| Microsoft Immersive Reader | Line focus, reading speed, reading preferences in one menu | Focus reading and one "Aa" menu | Search result |
| Google Classroom | A private comment thread attached to a specific piece of work | Teacher threads attached to a chapter and paragraph | Search result |
| Dunlosky and others, 2013 | Practice testing and spaced practice rated high; rereading rated low | The path moves from reading to practice; daily review stays | Search result (paper summary) |
| Van der Kleij and others, 2015 | Explanations had a larger effect (0.49) than only the right answer (0.32) or only right/wrong (0.05) | Always explain. Note: effects were smaller for school pupils | Search result (paper summary) |
| Nielsen Norman Group | Bottom sheets: short tasks only, a clear Close button, support Back, never stack them | Rules for every panel in this plan | Page read |
| W3C accessibility rules | Anything done by dragging needs a simple tap alternative; swiping alone is not enough | Every swipe also has a button | Page read |

**What we do not copy:** streak pressure, lives, leaderboards, coins and nagging notifications. The product plan already rules these out for children.
Small, calm feedback, such as a tick and a filled ring, is enough.

---

## 4. The new structure

### 4.1 Inside a chapter: three clear places

Today: `Chapter | Ask | Study`. New: **`Learn | Read | Ask`**.

- **Learn** is the start page of the chapter: the path and all the tools. It replaces Study.
- **Read** is only the text and the audio.
- **Ask** has two parts: **Tutor** and **My teacher**.

**The `Learn | Read | Ask` bar stays on every screen inside a chapter,** including mind map, flashcards, quiz, words, summary, listen mode and the teacher chat.
A student can always tap Learn and choose something else; the place in the cards or quiz is saved. Daily review mixes chapters, so it has no chapter bar.
Back returns to the page the screen was opened from.

```
Home ── chapter card ──> Learn (path) ──> Read ───────> end of chapter ──> next step
                           │
                           ├──> Mind map
                           ├──> Flashcards ─────────────────┐
                           ├──> Quiz ───────────────────────┼──> result ──> next step
                           ├──> Daily review ───────────────┘
                           ├──> Words · Summary · Listen mode · English help
                           └──> Ask ──> Tutor | My teacher
```

"Continue" on Home goes directly to the next unfinished step. **Tapping the chapter card itself opens Learn**, with every choice.

### 4.2 Where every current feature goes

| Feature today | New place |
|---|---|
| Source / Standard / Simple | Read: one slim row: **language button** (section 6.8), then **Standard / Simple**. Source is now the English language choice |
| Compare with | Read > **Aa** > "Show two versions together" |
| Text size, spacing, contrast, calm mode | Read > **Aa**, with live preview (also stays in Settings) |
| English help levels 0 to 3 | Read > **Aa** > "English help", and a tile on Learn. Shown only when the chapter language is not English |
| English terms recognised | Progress |
| Version, licence, sharing rule | Read > ⋮ > "About this chapter" |
| Teacher checked | A small tick beside the title. Unchecked paragraphs keep their warning |
| Listen to the chapter | Play button in the Read top bar, and a row on Learn |
| Listen from a paragraph or sentence | Tap a sentence > **Listen** |
| Ask about this | Tap a sentence > **Ask** |
| This is confusing, wrong word, wrong audio, other | Tap a sentence > **Report**, one panel with the four reasons |
| Copy link | Tap a sentence > More > Share |
| Go to the start | Read > ⋮, and an arrow button after scrolling far down |
| Word meaning, save word, see all uses | Tap the word > word panel |
| Equation steps, picture description | Stay in the text, with a clearer "Step by step" button |
| Player: previous, play, next, speed, close | Small player, which opens to a full player |
| Voice-only mode, ask by voice, quiz by voice | **Listen mode** |
| Mind map: Map, Tree, Outline | **List / Map** switch. List replaces Tree; "Show meanings" turns it into Outline |
| Expand all, collapse all, levels 1/2/3, save picture | Mind map > ⋮ |
| Map filters: all, exam-important, weak areas, terms | One "Show" button with the four choices |
| Memory test | Mind map > **Test me** |
| Topic: ask, jump to paragraph, hear it | Topic panel |
| Flashcards: Again, Hard, Good, Easy | Two buttons by default; all four with a switch in Settings > Study |
| Quiz: hint, two tries, reveal, easier question, look here | All stay, in the new practice screen |
| Key terms | **Words** |
| Summary, worked examples, comparison tables | **Summary** ("Chapter in one minute") |
| Saved quiz score, words and answers list | Learn (steps show results), Words (saved), Ask (history) |
| Four tutor styles | A small button above the question box |
| Suggested and follow-up questions | Empty chat, and under the latest answer |
| Save question for later, send to teacher | Ask, on each answer; status in My teacher |
| Teacher replies bell | Opens the exact reply |
| Daily review, Progress | Stay, with the new design |
| Audio download, share chapter, delete chapter | Chapter card > ⋮ |
| Import a chapter file | Home > "Add a chapter from a file" at the bottom |
| Audio dialogue, Subject atlas, Glossary Commons | One closed row at the bottom of Learn: "Coming later (samples)" |

### 4.3 Classes, subjects, textbooks and chapters (new)

Today a class is one subject, and Home has a dropdown to switch between classes. A school student has one class with many subjects, so the path becomes:

```
Home ──> Class 6 – A ──> Science ──> Curiosity (textbook) ──> 4 Exploring Magnets ──> Learn
  │       (subjects)     (textbooks)   (chapters)
  └── "Continue learning" card ────────────────────────────────────────────────────> Learn
```

| Screen | Shows |
|---|---|
| **Home** | A "New from your teacher" card when a chapter is published, **Continue learning** (the last chapter), **My classes**, then today's practice and teacher replies |
| **Class** | The class teacher, and one tile per subject: icon, colour, teacher, chapters ready, a "New" mark |
| **Subject** | The subject teacher with a **Message** button, and the textbooks, each with a cover and progress |
| **Textbook** | Every chapter of the book in order with its number. Each row says one thing: done, on this phone, **New**, tap to download, or not added by your teacher yet |

Rules:

- **One tap back to study.** Home's Continue card goes straight to the chapter. The class path is for browsing, not the daily route.
- **The path is always shown and every part is tappable:** "Class 6 – A › Science › Chapter 4" above the chapter.
- **Chapters not yet published stay in the list,** greyed with a lock, so the student sees the whole book and where they are in it.
- **A "New" mark follows the path** from Home to class, subject, textbook and chapter, until the chapter is opened.
- Home, Progress and Settings stay at the bottom on the class, subject and textbook screens.
- Each chapter keeps its own progress, language, saved words and chat with the tutor.
- "Join a class with a code" is on Home. The downloaded chapter shows the printed **book page** beside the text, so a student can follow in the paper book.

### 4.4 The teacher adds and publishes a chapter (new)

**The teacher's website is not redesigned.** It keeps its sidebar, dashboard, class list, chapter board, the seven steps of a chapter
(Sources → Draft → Review → Approve → Build → Preview → Publish), its three panels and Class insights. The plan only adds to these screens.
`mockups/teacher.html` uses the website's own stylesheets and marks each addition **New**.

| Screen today | What is added |
|---|---|
| Create a class | **Section** (A, B) and **Textbook** |
| Class: chapter board | A **Board \| Textbook** switch. Textbook lists every chapter of the book: Not added, its stage, or Published with "21 of 32 students have it" |
| Add chapter | **Chapter of the textbook**, which fills in the title and id. For restricted material, a note that students will see the textbook pages |
| Sources step and making | A stage that explains each page; each page is marked Explain or Short as it is done |
| Review & Editor | A first tab, **Pages** (section 4.5), with the book page beside what students get. The outline is grouped by page |
| Chapter Text, Glossary, Quiz, Flashcards, Preview as Student | The book page number on each item, and **Original** to open it in the existing file viewer |
| AI Flag Review | Page checks appear here, and block **Approve** like any other flag |
| Publish | **Also publish to** another class, a **tell students** tick, and how many students have the chapter |
| Class insights: What did they ask | A **List \| Chat** switch (section 8.3) and the textbook page of each question |

1. **Add:** pick the chapter of the textbook, upload its PDF, **Generate draft**.
2. **Check:** page by page on the Pages tab, then the other tabs as today. Anything the system is unsure of is a flag, and must be resolved before **Approve**.
3. **Publish:** approve, build, say what changed, choose the classes, publish. The button says how many students will get it.
4. **The student** sees the "New from your teacher" card, downloads once, and studies offline.

**How "Class 6 – A" gets its subjects.** The teacher's website keeps one class per subject ("Class 6 – A Science"), as today. Classes with the same
school, grade and section are shown to the student as one class with several subjects (section 4.3). That is why **Section** is added.

**Two things in the mockup need server work that does not exist yet:** the count of students who have the chapter (phones report no download event today),
and a notification for a new chapter (there is no push messaging).

**Textbook rights.** NCERT books are marked "not to be republished". Before this is used with real students, decide what a teacher may upload and what students may
receive, and keep textbook files out of the public repository. The mockup's text for chapter 4 is its own wording. Its page pictures and cut-out figures
are real pages of the book: they are made on this computer by `mockups/render-book.py` and are not in the repository.

### 4.5 Page by page: what the student reads, and the original page (new)

The teacher uploads the **whole chapter as one PDF** (18 pages for "Exploring Magnets"). The system goes through **every page** and writes what the
student needs in order to understand it. It does not copy the page.

**What each page becomes**

| The teacher sees it as | The student gets | Used for |
|---|---|---|
| **Explain** | Simple explanations, the page's pictures with a few words on what each one shows, and the steps of an activity | Teaching pages |
| **Short** | A few sentences with the main point | Stories, riddles, exercises, projects |
| **Skip** | A one-line note that nothing here needs studying | Covers, blank or note-taking pages |

The system suggests one of the three for each page and **the teacher can change it** before publishing. In the mockup 13 pages are explained and
5 are short; the teacher can switch any of them.

**In the app**

- **Read** is grouped by textbook page. Each group shows its page number and an **Original** button. The top bar says "Page 3 of 18" and opens a grid of all pages.
- **Original pages:** the whole chapter opens inside the app **at exactly that page**, with zoom, Previous and Next, a grid of all pages, and
  **Explain this page**, which goes back to the same place in Read. Back returns to where the student was.
- The same way in from a tapped sentence, a tapped picture, the source of a tutor answer, a tile on Learn and Read > ⋮.
- Skipped and shortened pages can **always be opened** in the original, so nothing is hidden from the student.
- **Flashcards and quiz cover the whole chapter,** not one page. Each card and question says which book page it comes from. Skipped pages add none.
- The pages are part of the chapter download, so they open offline.

**What the system does today, and what is needed**

| Today | Needed |
|---|---|
| Keeps the textbook's sentences and translates them (Standard and Simple) | A step that writes explanations for each page, explains its pictures, and suggests Explain, Short or Skip |
| At most **12 flashcards and 8 quiz questions** per chapter | A number that grows with the chapter and draws from every page (the mockup has 21 and 16) |
| Knows each paragraph's page while making the chapter, then drops it | Keep the page number in the chapter, with each page's title and choice (a change to the chapter contract) |
| Cuts out pictures and describes them | Check the cut-outs on real textbooks; the mockup's were cut by hand |
| Draws page pictures for the teacher's preview | Put those page pictures in the chapter download |

**Page pictures rather than the PDF file.** For this chapter the pictures are 3.2 MB and the PDF is 7.5 MB. Pictures look the same as the pages,
open at any page at once, and need no PDF reader added to the app. The student cannot select or search the text in them; the explanations in Read can be.

**Accuracy.** Explanations written by AI can be wrong in ways a translation is not. The teacher checks them page by page beside the original,
and the student can always compare. No AI wrote the mockup's explanations; they were prepared by hand.

---

## 5. Shared rules for every screen

**Layout**
1. One main button per screen, in the same place at the bottom, within thumb reach.
2. At most one box around content. Today there is often a box inside a box inside a box.
3. In a chapter, the top bar shows **back, chapter title, Aa, play, ⋮**. The logo and the "Online" label go. A message appears only when the phone is offline.
4. Panels from the bottom are for short things. They have a visible Close button, close with Back, and never open on top of each other.

**Size and text**

| Item | Size |
|---|---|
| Anything tappable | At least 48 × 48, 8 apart |
| Main button | 52 high, full width on a phone |
| Chapter text | 18 by default, line height 1.7 for Indian scripts such as Devanagari |
| Quiz question and card front | 20 to 24 |
| Smallest text anywhere, including the map | 13 |
| Page edge | 16 |

**Colour:** blue for the main action, green for right or done, amber for "look again", red only for errors and deleting. Always add an icon or word, never colour alone.
Use the existing [tokens.css](design/tokens.css); do not add a second colour system.

**Movement:** card turn 240 ms, panel 240 ms, tick 160 ms. All off in calm mode. **Touch feedback:** a light vibration for right and wrong, with a switch.

**Words the student sees**

| Today | New |
|---|---|
| Audio: from the chapter pack | (remove) |
| Version 1 · 18 KB on phone | On this phone |
| Review: 10 · New: 10 · ~3 min | Practise 10 questions · about 3 min |
| Voice-only mode | Listen mode |
| English help, Level 0 | English help: Off |
| My weak areas | Topics to practise |
| Licence: Teacher-authored | Made by your teacher (in "About this chapter") |
| 1 2 3 4 | From the chapter: 4 parts |
| Speech may be processed by your browser's maker | Your voice is turned into text by your phone's speech service |

Translated versions of these need a review by a native reader before release.

**Every page has four designed states:** loading (grey shapes in the final layout), empty (one sentence and one button), error (what happened and "Try again"), offline (what still works).

---

## 6. Screen by screen: learning

### 6.1 Downloaded chapter card (Home)

On Home this is the **Continue learning** card (section 4.3), with the subject and chapter number above the title. Other chapters are listed in their textbook.

```
┌──────────────────────────────────────┐
│ 02  Food from sunlight            ⋮  │   ⋮ = language, download audio, share, delete
│     English · Hindi                  │
│     ● Read  ● Map  ○ Cards  ○ Quiz   │
│ [        Continue: Flashcards      ] │
└──────────────────────────────────────┘
```

- The card has one button. Today it can have three.
- **Tapping anywhere else on the card opens Learn.** A small "See everything in this chapter ›" line says so.
- Right after download, the button becomes **"Start"** without moving the page. A short line confirms: "Ready. Works without internet."
- An update shows as "Your teacher updated this chapter", with what changed when the teacher wrote a note.

### 6.2 Learn: the chapter's start page

```
←  Food from sunlight                  ⋮
┌──────────────────────────────────────┐
│ NEXT                                 │
│ Flashcards · 8 cards · about 3 min   │
│ [              Start               ] │
└──────────────────────────────────────┘
YOUR PATH
 ✓  Read          5 of 5 parts
 ✓  Mind map      Seen
 ➜  Flashcards    0 of 8 known
 ○  Quiz          6 questions
MORE WAYS TO LEARN
 Listen mode             Words · 4
 Summary · 1 min         Language · English
 ▸ Coming later (samples)
──────────────────────────────────────
     Learn        Read        Ask
```

- **Any step can be opened at any time.** The arrow is a suggestion, not a lock.
- A step is done when: Read = all parts seen; Map = opened, with at least two branches looked at; Cards = every card tried once; Quiz = finished once.
- **Going back to what you were doing:** if cards or a quiz were left halfway, the top card says "Continue where you stopped: Flashcards · card 3 of 8" instead of "Next", and Home's button does the same. The step's row in the path also goes back to that card.
- First visit only: three short tips, with Skip. After that, "How this works" is in ⋮.

### 6.3 Read

```
←  Food from sunlight  ✓      Aa  ▶  ⋮
[ English ▾ ]  [  Standard  | Simple  ]
How plants make food

Plants make their own food using
sunlight, water and carbon dioxide.
▓This process is called photosynthesis.▓

┌──────────────────────────────────────┐
│ ▶ Listen   💬 Ask   ⚑ Report   ⋯    │   appears after tapping a sentence
└──────────────────────────────────────┘
[ ‹ Previous ]   Part 2 of 5   [ Next › ]    shown at other times
```

- **Goal:** the first line of the chapter starts in the top quarter of the screen.
- The top bar and level row hide when scrolling down and return when scrolling up. They stay visible when a screen reader is on.
- **Tap a word** with a dotted line: word panel with meaning, example, Listen and Save. **Tap a sentence:** the action bar above. Sound never starts without pressing Listen or Play.
- Changing the level keeps the same sentence in view.
- **Aa panel:** text size, spacing, contrast, focus reading (one paragraph bright, the rest dimmed), English help, two versions together.
- **Show two versions together** stacks the pair sentence by sentence and marks the words that changed.
- **Previous and Next paragraph:** a slim bar above the tabs, `‹ Previous · Part 2 of 5 · Next ›`, jumps between paragraphs and marks where the student is. Scrolling works as before and keeps the count right.
- **End of chapter:** "You finished reading. Remember it better with 8 quick cards." `[Start flashcards]` and "Choose something else".
- Arriving from a quiz, map or answer shows a **"Back to quiz"** button until it is used or closed.

### 6.4 Audio

```
Small:  ▶  This process is called…            1×   ✕
Full:   sentence in large text
        ⏮  ▶  ⏭      ━━━━━━━──── 6 of 9
        Repeat sentence · Speed · Sleep timer · Follow text
```

- The small player is one row, above the tabs, and never covers the text being read.
- The Play button in the top bar turns into Pause.
- "Follow text" pauses when the student scrolls away and shows "Back to the sentence".
- If audio is not downloaded: "Download audio (161 KB)" where the player would be.
- Later: lock-screen controls, because the sound already continues in the background without any.

### 6.5 Words

- A list with search. Each row shows the word, its English name and a save star. Tap a row to see the meaning and example.
- Filters: All, Saved, To practise. A saved word can also be **removed**, which is not possible today.
- **"Practise my words"** starts flashcards for the saved words only. Cards are already linked to words in the chapter data.

### 6.6 Summary, worked examples, tables

- "Chapter in one minute" with a Listen button. Worked examples show **one step at a time** ("Show next step").
- Wide tables become stacked cards on a phone, with no sideways scrolling.

### 6.7 Listen mode

- Full screen with very large Play, Back and Next buttons, the current sentence in large text, and "Ask by voice" and "Quiz by voice" below.
- A button that cannot work on the phone is not shown. One line explains why and offers typing.

### 6.8 Chapter language (new feature)

The student chooses the language of the **lesson**. This is separate from the app language, which changes buttons and menus.

```
Chapter language                        ✕
 English                              ✓    On this phone
 Hindi                                     Download · 214 KB
 Telugu                                    Not added by your teacher yet
```

- **English is the default.**
- It changes the chapter text, audio, words, flashcards, quiz, mind map, summary and tutor answers together. A screen never mixes two languages by accident.
- **Progress, saved words and the quiz place stay** when the language changes, because each item keeps the same id in every language.
- Where: the language button on Read, a tile on Learn, the chapter card's ⋮, **Aa**, and Settings (for new chapters).
- Each language is downloaded once, when first chosen, and then works offline.
- Only languages the teacher has added **and checked** can be chosen. A machine translation is never shown to a student unchecked.
- Messages between student and teacher are shown as written. They are not translated.
- "English help" (terms in brackets and so on) appears only when the chapter language is not English.

**What it needs beyond the app.** Today a published chapter holds English source sentences and **one** other language, and a class has one language.

| Part | Change |
|---|---|
| Contracts | A chapter and a class can list several languages, with text, words, study material, map, answers and audio for each. Old chapters keep working |
| Content pipeline | Make each chosen language. **English needs work too:** its sentences exist, but Simple English, the English quiz, cards, map, answers and audio do not |
| Teacher website | The teacher picks languages and reviews each one before publishing |
| Tutor service | Answer in the chapter language the app sends |
| App | Ask for the language, download it, remember the choice, and load the right font and voice |

---

## 7. Screen by screen: practice

### 7.1 The shared practice screen

Flashcards, quiz and daily review use the same frame, so a student learns it once.

```
✕   ━━━━━━━━━━━━━━──────────────    3 / 8
                 one task
[             main button              ]
```

- **Previous** sits beside the main button from the second item on. In the quiz it opens the earlier question with its answer, which can be tried again without changing the score.
  On flashcards it returns to the last card so the choice can be changed. It replaces Undo.
- ✕ or Back leaves at once and the place is saved: "You stopped at card 3. Continue?" No guilt message.
- "From the chapter" opens the paragraph in a panel **on top of** the task, so the place is never lost.
- The end screen always has the same three parts: how it went, what to practise, and the next step.

### 7.2 Flashcards

```
✕   ━━━━━━━───────────────────    3 / 8          ✕   ━━━━━━━───────────────────    3 / 8
┌──────────────────────────────────────┐         ┌──────────────────────────────────────┐
│                                      │         │ The process by which plants use      │
│            Photosynthesis            │   tap   │ sunlight, water and carbon dioxide   │
│                                      │  ────>  │ to make their own food.              │
│                                      │         │ From the chapter ›                   │
│            Tap to turn               │         │                                      │
└──────────────────────────────────────┘         └──────────────────────────────────────┘
[            Show answer               ]         [ Still learning ]      [    I know it   ]
```

- Tap anywhere on the card, or the button, to turn it. The card fills most of the screen.
- **Two choices:** "Still learning" (saved as *Again*) and "I know it" (saved as *Good*). Swiping left or right does the same. The review timing keeps working.
- Students who want Hard and Easy switch on "Show four choices" in Settings.
- **Previous** returns to the last card, because a mis-tap is easy.
- "Still learning" cards come back at the end of the same session.
- End: "You know 6 of 8. These 2 need another look", with the two cards listed and `[Practise these 2]`. Below: "They will come back in your daily practice tomorrow."

### 7.3 Quiz

```
✕   ━━━━━━━━━─────────────────    2 / 6          ┌ after Check ─────────────────────────┐
What is the process by which plants              │ ↻ Not yet. Look again                │
make their own food called?                      │ You chose the green substance in     │
┌──────────────────────────────────────┐         │ leaves. The question asks for the    │
│ A   Photosynthesis                   │         │ name of the process.                 │
├──────────────────────────────────────┤         │ From the chapter ›     Ask tutor ›   │
│ B   Chlorophyll                  ●   │         │ [            Try again             ] │
└──────────────────────────────────────┘         └──────────────────────────────────────┘
💡 Hint
[               Check                  ]
```

- The whole row is the answer button, at least 56 high, with letters A to D. The small round radio buttons go.
- The result appears **in the same place as the main button**, so it is never below the fold as it is today.
- First wrong answer: why that choice is tempting, then try again. Second wrong answer: the right answer, the explanation, and "Try an easier one".
- A right answer also shows its explanation. A small tick and a light vibration, no confetti storm.
- **End screen:** "4 of 6 right on the first try", then every question with ✓ or ↻. Tap one to see the explanation. Main button: `[Practise the 2 I missed]`. Second: "Do the whole quiz again".

### 7.4 Daily review

- Same frame. A small label says which chapter the question comes from.
- **Only bring in items from chapters the student has opened.** Today a student who has read nothing is told "Review: 10".
- Home shows one line: "Practise 10 questions · about 3 min".

### 7.5 Mind map

On a phone, start with a list that can be read. The picture is one tap away.

```
←  Mind map        [ List | Map ]      ⋮        ←  Mind map > Gas exchange
Food from sunlight                              ┌──────────────────────────────────────┐
▌ How food is made               1 ›   tap      │ Carbon dioxide              ★ exam   │
▌ What the leaves do             1 ›  ────>     │ A gas that plants take in to make…   │
▌ Gas exchange                   2 ›            │ ▶ Listen   💬 Ask   Read in chapter  │
▌ The full reaction              1 ›            ├──────────────────────────────────────┤
[ Show: All ▾ ]          [  Test me  ]          │ Oxygen                      ★ exam   │
```

- **List:** the main branches, each with its own colour. Tap one to open only that branch, with the path at the top to go back.
- **Map:** opens on the main topic and its first branches at a readable size. Tapping a branch moves to it. It never shrinks words below 13 to fit everything; the student moves around instead. A "See all" button gives the overview.
- One toolbar row. Everything used rarely is in ⋮.
- The topic panel closes with ✕ or Back and the map stays open.
- **Test me** hides the words. The student thinks, taps to show, and answers "I knew it" or "Not yet". This feeds the daily review, as today.
- Tablets and wide screens keep the map on the left and details on the right.
- Keep the current keyboard and screen-reader support; the list uses the same code as today's Tree.

---

## 8. Screen by screen: asking, and talking with the teacher

### 8.1 Ask > Tutor

```
[  Tutor  |  My teacher •1  ]
        Ask anything about this chapter.
        Answers come only from your chapter.
  › How do plants make their food?
  › What is photosynthesis?
  › Which green substance is in leaves?

[ Explain simply ▾ ]
[ Type your question…           🎤  ➤ ]
```

- The question box is always visible at the bottom, above the keyboard.
- Suggestions (three at most) show only in an empty chat. After that, up to two follow-up questions sit under the latest answer.
- **The four tutor styles** open from the small button, each with one line: *Explain simply · Give me hints · Exam revision · Test me*.
- An answer has: the text, **"From the chapter ›"** (opens the paragraph in a panel), and `Listen · Test me on this · Ask my teacher`.
- "Ask about this" arrives with the sentence as a quote above the box. The student types or picks "Explain this" or "Give an example".
- The conversation is still there after leaving, also offline. "Clear chat" is in ⋮.
- While waiting: "Looking in your chapter…" with a moving placeholder and Stop. Offline: "No internet. Here are the closest parts", and `[Ask when I am online]`.

### 8.2 Ask > My teacher: a chat

My teacher opens **full screen and looks like any messaging app**, because students already know how to use one.

```
←  (PM)  Priya Menon                         ⋮
         Your teacher · Biology 10 – A
      🔒 Your teacher sees your messages and
         the chapter, not your name.
                 Yesterday
                    ┌─ Paragraph 5 ──────────────┐
                    │ What does a leaf do at     │
                    │ night?          17:40  ✓   │
                    └────────────────────────────┘
                   Today · New reply
┌─ You: What does a leaf do at… ─┐
│ There is no sunlight at night, │
│ so the leaf does not make      │
│ food.                  09:12   │
└────────────────────────────────┘
[ 👍 That helped ]  [ I still have a doubt ]

[ ＋ ]  [ Message                      ]  [ 🎤 ]
```

- Student's messages on the right, teacher's on the left, day labels, times, and a "New reply" marker.
- **Status under each message:** ◷ waiting (offline), ✓ sent. ✓ appears only when the server has accepted it. No "typing", "online" or "seen" unless the server can really report it.
- **Reply to a message:** swipe it right, or tap it and choose Reply. The reply shows the quoted message.
- **＋** attaches a paragraph of the chapter. The teacher sees it with the question.
- **🎤** turns speech into text that can be checked before sending. It does not send a voice recording.
- "That helped" adds 👍 and sends no new question. "I still have a doubt" replies to that message.
- The privacy line stays at the top of the chat. Sending from a tutor answer still asks first.
- "Report" on a sentence appears in the chat too: "You told your teacher: this is confusing."
- The bell and the Home tile open the chat at the new reply.

**With today's server** each student message is one question with one reply, so this chat needs no server change. A teacher **writing first**, sending a second reply, or sharing pictures or voice would need one. It is not an instant chat: replies arrive when the teacher answers.

### 8.3 What the teacher sees

The Class insights page already lists questions, drafts a reply and can add the answer to the chapter. Keep that list, and add a **List | Chat** switch. Chat shows:

- A list of questions, newest first, marked New or Replied, each "Student · no name".
- Opening one shows the question with its paragraph, a reply box at the bottom and "Draft with AI".
- After replying, offer **"Add this answer to the chapter for everyone"** (this exists; make it the visible next step).
- Questions stay without a name, as today, and both sides say so.

### 8.4 Students and other students

- **Questions from your class:** answers the teacher added to the chapter appear in Ask as "Asked in your class", with no names. Every shared answer has been approved by the teacher.
- **Share a chapter** with a friend stays, once B1 is fixed.
- **Open chat between students is not included.** The product plan rules it out, and chat between children needs moderation, blocking and reporting.

---

## 9. Progress

```
Food from sunlight
✓ Read   ✓ Map   ● Cards 6 of 8   ○ Quiz
To practise:  Chlorophyll · Oxygen           [ Practise ]

This week
32 min learning · 24 questions practised · 5 words saved
```

- Say what to do next, not only numbers. Tapping a topic opens its cards.
- Add the parts of the product plan still missing: quiz trend, how much is likely remembered (from the review timing), and time listened.
- No ranks and no comparison with other students. Say plainly whether progress is shared with the teacher.

---

## 10. Building it

**New shared parts** (in `services/learner/src/components/`)

| Part | Used by |
|---|---|
| `ChapterBar` | Learn, Read, Ask |
| `PracticeFrame` (close, progress, main button, end screen) | Flashcards, quiz, review, Test me |
| `Sheet` (close button, Back, focus, safe area, one at a time) | Words, Aa, topic, report, sources |
| `SourcePeek` (paragraph in a panel) | Quiz, cards, Ask, summary |
| `MiniPlayer` and `FullPlayer` | Read, Listen mode |
| `ChapterPath` (steps and the next step) | Home card, Learn, end screens, Progress |
| `LanguagePicker` and one place that loads content by language | Every chapter screen (section 6.8) |

**Saved on the phone** (new, with an upgrade that keeps existing data)

- Progress: paragraphs seen, finished steps, the quiz and card place, time listened.
- Questions: id, chapter, paragraph, text, status. Replies already carry the same id, so they can be joined **without a server change**.
- Conversation: per chapter, including answers that came from the chapter itself.
- The chapter language, and which languages are downloaded.

**For classes, textbooks and publishing** (sections 4.3 and 4.4). These need the server, unlike most of this plan:

| Part | Change |
|---|---|
| Data | Each class stays **one subject with its teacher**, as today, and gains a **section** and one or more **textbooks** with numbered **chapters**. Classes with the same school, grade and section are grouped for students. There are no section or textbook fields today |
| Moving existing data | Current classes keep their chapters and progress. Until a section is filled in, each shows to students as its own class |
| Class index sent to phones | Include subjects, textbooks and chapter numbers, so the screens work offline |
| Learner app | Class, Subject and Textbook screens; the class dropdown goes; a "New" mark until opened |
| Teacher website | The additions in section 4.4, on the screens it has today |
| Chapter contents (section 4.5) | Page number on each paragraph and picture; a list of pages with title and Explain, Short or Skip; page pictures in the download |
| Chapter making (section 4.5) | Page-by-page explanations and picture explanations; more cards and questions, from every page |
| Learner app (section 4.5) | Read grouped by page, the original-page viewer, page grid |
| Notifications | A push message for a new chapter is not built today; the "New" card works without it |

**Addresses:** keep every current link working. `/study` opens Learn. Panels add a history step so Back closes them.

**Android parts needed:** save and share files, text-to-speech, speech input with permission, vibration, system bar style. Choose maintained plugins and test each on the phone.
Capacitor 8 has built-in system bar support, so B6 may need no extra plugin.

**Size:** the app is about 189 KB compressed against a 150 KB goal, which you chose to handle later. This plan adds no large library, and practice screens keep loading only when opened.

---

## 11. Order of work

Each phase leaves a working app that can be tried on your phone.

| Phase | Contents | Size | Done when |
|---|---|---|---|
| **1. Fix what is broken** | B1 to B22, except those solved by a later screen (B8, B10, B12, B15, B21) | Medium | Each fix is repeated on the phone. No button claims success when nothing happened |
| **2. Navigation** | `Learn / Read / Ask`, chapter bar, path, `Sheet`, `SourcePeek`, `PracticeFrame`, B8 | Large | Every row in section 4.2 can be reached, and Back works from each |
| **3. Read and listen** | Quiet reader, sentence bar, Aa, player, end of chapter, B21 | Large | First line of text in the top quarter at 360 × 800 |
| **4. Practice** | Flashcards, quiz, review, saved place, end screens, B10 | Large | A quiz can be left and continued; missed questions can be practised alone |
| **5. Ask and teacher** | Tutor chat, history, My teacher, B12, B15 | Large | Send offline, go online, teacher replies, student opens that exact reply |
| **6. Mind map, words, summary, Listen mode** | Sections 6.5 to 6.7 and 7.5 | Medium | No text under 13 in the map; every map feature is still there |
| **7. Home, progress, finish** | Card, progress page, empty and offline states, light mode, Hindi text | Medium | All checks in section 12 pass |
| **8. Chapter languages** | Section 6.8: contracts, pipeline, teacher review, download, switch | Large | A teacher publishes English and Hindi; a student switches offline and keeps their progress |
| **9. Classes, textbooks, publishing** | Sections 4.3 and 4.4: data model, class index, three student screens, teacher flow | Large | A teacher publishes a textbook chapter to a class; a student finds it under its subject and textbook and studies it offline |
| **10. Page by page, original pages** | Section 4.5: contract, chapter making, teacher page review, Read by page, page viewer | Large | Every page of an uploaded chapter is explained, shortened or skipped; offline, a student opens the original page from any part of it |

Phases 2 and 4 change the student's experience the most. Phase 8 also changes the server and the teacher website. To have English chapters sooner, move it up:
from phase 2 on, the screens should read the language from one place. Phase 9 also changes the server; decide early whether it comes before phase 2, because Home depends on it.
Phase 10 changes how a chapter is made, so try it on one real chapter first and have a teacher judge the explanations before building the screens.

---

## 12. How we know it is better

**With students:** give five students from the class these tasks, without help. Note where each one stops.

1. Start the chapter and find the meaning of a word.
2. Finish the flashcards.
3. Do the quiz and practise what you got wrong.
4. Find the topic "oxygen" in the mind map.
5. Send a question to your teacher and find the reply.
6. Open the textbook page that the explanation of a picture came from.

Goal: at least four of five finish each task alone. The same test on today's app first gives a fair comparison.

**On every screen:**

- Phone sizes 360 × 800 and 412 × 915, the tablet layouts, light, dark and high contrast, largest text, and every chapter language (English and Hindi first).
- Nothing cut off, nothing under Android's buttons, no sideways page scrolling.
- Everything tappable is at least 48. Every swipe has a button. Works with TalkBack.
- Works offline, with an honest message where it cannot.
- The existing automatic tests are updated and pass, plus new ones for: path progress, leaving and continuing a quiz, reply matched to question, and Back closing panels.

---

## 13. Decisions for you, and what is left for later

**Decisions** (the plan assumes the recommended answer)

| Question | Recommended |
|---|---|
| Tab names `Learn / Read / Ask`? | Yes |
| English as the default chapter language? | Yes, as you asked |
| Show unpublished chapters, locked, in the textbook list? | Yes, so the student sees the whole book |
| May teachers upload textbook pages such as NCERT's, and may students see the original pages in the app? | **Decide before real use** (sections 4.4 and 4.5) |
| Should the system skip unneeded pages on its own? | No: it suggests, the teacher decides, and the original page stays open to the student |
| Offer a language only after the teacher has checked it? | Yes |
| Two flashcard choices, with four in Settings? | Yes |
| Mind map opens as a list on phones? | Yes, and it remembers the last choice |
| Sample tools in one closed row until they are real? | Yes, so students do not mistake made-up content for lessons |
| Speech input: the phone's speech service may send the voice to its provider | Ask permission clearly, and offer it only if you accept this |

**Later, as you asked (sign-in and security):**

- On a shared phone, a new student sees the last student's progress, questions and teacher replies, and inherits their sharing choice. **Fix this before students share phones.**
- The Privacy page says there are no accounts, which is no longer true.
- Changing the language does not update the whole screen at once.
- Back on "Reset your password" leaves the app.

**Also later:** languages beyond English and Hindi (each needs a font, a voice and a quality check), the app size, and speed measurements.

---

## 14. Sources

**Pages read**
- [Duolingo: the new home screen](https://blog.duolingo.com/new-duolingo-home-screen-design)
- [Khan Academy: five ways practice is more motivating](https://blog.khanacademy.org/five-ways-khan-academy-is-making-student-practice-more-motivating/)
- [ustwo: Brilliant case study](https://ustwo.com/work/brilliant/)
- [9to5Google: NotebookLM app flashcards and quizzes](https://9to5google.com/2025/11/06/notebooklm-app-flashcards-quizzes/)
- [Nielsen Norman Group: bottom sheets](https://www.nngroup.com/articles/bottom-sheet/)
- [W3C: dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements)

**Search results only** (the page was blocked or not opened)
- [DIKSHA mobile app features](https://diksha.gov.in/help/getting-started/diksha-mobile-app/app-feature.html) and [release notes](https://diksha.gov.in/help/release-notes/pdf/DIKSHA-Release-Notes-V-5.2.0.pdf)
- [Google Classroom: redesigned home page](https://workspaceupdates.googleblog.com/2026/07/redesigned-google-classroom-homepage-with-tailored-views-based-on-users-role.html)
- [Nielsen Norman Group: breadcrumbs](https://www.nngroup.com/articles/breadcrumbs/) and [Baymard: hierarchy on mobile](https://baymard.com/blog/implementing-mobile-hierarchy-breadcrumbs)
- [Khan Academy: course progress at a glance](https://support.khanacademy.org/hc/en-us/articles/48487691680653-Update-See-your-course-progress-at-a-glance-in-Khan-Academy-Reimagined)
- [Google: designing engaging apps for children](https://developers.google.com/building-for-kids/designing-engaging-apps)
- [Quizlet flashcards](https://quizlet.com/features/flashcards)
- [Independent teardown of Brilliant's lessons](https://github.com/zhipengzhu1-dotcom/10-18-2026-Organic-Chemistry/issues/8)
- [MindNode outline mode](https://www.macstories.net/reviews/mindnode-for-ipad-and-iphone-adds-editable-outline-mode/) and [XMind on a phone](https://theappgroove.com/posts/mind-mapping-on-a-phone-screen-why-xmind-s-mobile-mode-is-better-than/)
- [Microsoft Immersive Reader](https://support.microsoft.com/en-us/accessibility/word/use-immersive-reader-in-word)
- [Google Classroom feedback and private comments](https://support.google.com/edu/classroom/answer/9093530?hl=en-uk)
- [Dunlosky and others: effective learning techniques](https://journals.sagepub.com/doi/abs/10.1177/1529100612453266)
- [Van der Kleij and others: feedback in computer-based learning](https://www.researchgate.net/publication/272923307_Effects_of_Feedback_in_a_Computer-Based_Learning_Environment_on_Students'_Learning_Outcomes_A_Meta-Analysis)
- [Android: making apps accessible](https://developer.android.com/guide/topics/ui/accessibility/apps)
- [Capacitor safe areas guide](https://capawesome.io/blog/capacitor-edge-to-edge-and-safe-areas-guide/)

**Not found:** reliable descriptions of how BYJU'S, Vedantu, Physics Wallah or Toppr show the status of a student's question. Section 8 is based on Google Classroom's thread idea and on what this app already stores.
