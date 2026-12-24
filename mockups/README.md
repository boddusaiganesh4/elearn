# eLearn new UI mockup

A clickable mockup of the redesign in [UI-ENHANCEMENT-PLAN.md](../UI-ENHANCEMENT-PLAN.md), at the size of a Motorola Edge 70 Pro screen (452 x 985). It is separate from the app: no app code uses it.

**Open it:** double-click `index.html`. No server or internet is needed.

**Textbook pictures (once per computer):** the page pictures of chapter 4 are not in the repository. Put the chapter's PDF in the repository root as
`TestBook.pdf`, then run in this folder:

```
..\.venv\Scripts\python.exe render-book.py
```

It writes `book/` (18 pages and the cut-out figures), which git ignores. Without it the mockup works, but those pictures are missing.

- Tap inside the phone as you would in the app. The `‹` button under the screen acts as Android Back.
- The list on the left jumps to any screen. The numbers are the plan's sections.
- Above the list: dark or light, text size, offline, start over.

**Classes to chapter:** Home → Class 6 – A → Science → Curiosity → 4 Exploring Magnets. Science Club holds "Food from sunlight".

**Teacher's website:** the "4.4" entries in the list show it: dashboard, classes, adding a chapter, checking, publishing, and then the student's phone. It is drawn
with the website's own stylesheets from `services/studio`, with the planned additions marked **New** (the tick above it hides the marks).
It is arranged as **Class → Subject → Chapters**, as the real website is now:

- **Classes** has one card for each grade and section, grouped by grade, with "Your subjects" shortcuts straight to the subjects you teach.
- **A class** lists its subjects, each with its teacher, textbook and progress. Students are added once, here, for every subject.
- **A subject** has its chapters (list or board), and chapters are added from inside it. Questions, insights and words belong to the subject.

`teacher.html` also opens on its own. The PDF is not really read; the chapter is already prepared. Buttons that would do what they do today only say so.

**Page by page (the "4.5" entries):** Read is grouped by textbook page, and **Original** opens the whole chapter at that page. In the teacher's check, each page can be set to Explain, Short or Skip, and the student's Read follows. Flashcards and quiz cover the whole chapter.

**Chapter language:** English by default; tap the language button on Read to switch to Hindi.

**Chapter 4, "Exploring Magnets":** from the Class 6 Science textbook (NCERT *Curiosity*). Every explanation and question was written for this mockup, by hand and not by the app's AI. The original pages, and all pictures except one force diagram, are the book's own; it is marked "not to be republished", so they stay on this computer. The recordings in `audio/m/` use a Windows voice. The other chapter titles are the book's contents list from memory; check them against the book. The other subjects, teachers, students and progress are made up.

**What is real:** the English chapter sentences, and all the Hindi content and Hindi recordings, come from the published chapter "Food from sunlight".

**Teacher's website, made up:** the teacher, classes, counts, student questions and drafting progress. A change to the website's stylesheets shows here too;
a change to its screens does not, because the mockup's own script draws them.

**What is made up:** Simple English and the English words, flashcards, quiz, mind map and tutor answers (the published chapter has them only in Hindi); the English recordings, made with a Windows voice; the equation and worked example (the chapter has none), the weekly progress numbers and quiz graph, the teacher replies and the class question. The tutor picks from the chapter's prepared answers; no AI is called. Voice, share and file picking only show a message.

**Not redrawn:** sign-in, fingerprint unlock and account pages, which the plan does not change.
