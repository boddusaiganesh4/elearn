# eLearn new UI mockup

A clickable mockup of the student app's redesign, at the size of a Motorola Edge 70 Pro screen (452 x 985). It is separate from the app: no app code uses it.

**Open it:** double-click `index.html`. No server or internet is needed.

**Textbook pictures (once per computer):** the page pictures of chapter 4 are not in the repository. Put the chapter's PDF in the repository root as
`TestBook.pdf`, then run in this folder:

```
..\.venv\Scripts\python.exe render-book.py
```

It writes `book/` (18 pages and the cut-out figures), which git ignores. Without it the mockup works, but those pictures are missing.

- Tap inside the phone as you would in the app. The `‹` button under the screen acts as Android Back.
- **Back** works as on Android: Home is underneath everything, so Subjects, Progress and You go back to Home. Inside a chapter, Read and Ask go back to the chapter page. A picked sentence or an open sheet is closed first.
- The list on the left jumps to any screen. The numbers are the plan's sections.
- Above the list: dark or light, text size, offline, start over.

**The new look (the "Home to chapter (new look)", "Sign in (new look)", "8 Ask and teacher" and "9 Progress and You" entries):** the whole student app now shares the voice bubble's world. It is not in the real app yet.

- **Colour:** each subject has its own colours and drawing, a day scene in light and a night scene in dark. Reading, quiz answers and chat stay plain, so nothing competes with the text.
- **Fewer steps:** Home → Subject → Chapter. Home has one gold button for the next step, then what is waiting today.
- **Bottom bar:** Home, Subjects, the bubble, Progress, You. Inside a chapter: Home, Chapter, the bubble, Read, Ask. Practice screens have no bar.
- **Movement:** a card opens into its page and Back folds it up again; the drawing travels along; tabs slide the way they lie. *Calm mode*, or the computer's "reduce motion", turns it all off.
- **Settings** are under You, in short pages: Appearance (phone, light, dark, high contrast, calm), Reading, Study, Language and audio, Storage, Privacy, Account, Help.

Files: `css/app.css` (the look), `css/type.css` (the letters), `js/art.js` (drawings and subject colours), `js/screens-you.js` (Progress, You, sign-in), `js/motion.js` (movement).
The letters are Atkinson Hyperlegible Next by the Braille Institute (SIL Open Font License 1.1), renamed "eLearn Sans" because its zero was changed to one without a slash. All drawings were made for this mockup.

**Voice bubble (the "Voice bubble (new)" entries):** the round bubble sits in the middle of the bottom bar, or in the top corner on practice screens. Drag it anywhere; drop it near its place and it goes back. Tap it, then:

- **Subjects → chapters → audio.** Swipe right for next and left for previous, or use the arrows. Each name is spoken. Tap to open.
- **While a chapter plays:** tap to pause, double tap to start again, swipe to change chapter, tap the wave to jump.
- **Tap the bubble again to give a command:** "open subjects", "open chapters", "open Exploring Magnets", "continue", "next chapter", "faster", "open tutor".
- **In the tutor** the student asks questions, messages the teacher (sent only after "yes") and hears replies. The message appears in My teacher.
- **Keyboard:** left and right arrows, Enter, Escape.

The wave follows how loud the voice really is. For recordings that comes from `js/voice-levels.js`, made by `voice-levels.py` (needs ffmpeg; run it again if the recordings change).
All movement stops when the computer is set to reduce motion.

*Not real yet:* the microphone is not used, so pick or type what the student says. No Gemini is called: the tutor uses the chapter's prepared answers.
Only "Exploring Magnets" plays recordings; the other chapters are three-sentence samples read by an English voice on this computer. Voice is in English only, so it lists four subjects.
Files: `js/voice.js`, `js/voice-data.js`, `css/voice.css`, and `js/motion.js` for the movement between the app's own screens.

**Audio lesson (the "Audio lesson: Priya and Ravi (new)" entries):** the chapter as a conversation between a teacher and a student.

- **Teacher:** the chapter's *Audio lesson* tab. Make the lesson, then read, hear, change, add or remove lines, look at the marked ones, and approve. "Hear it on a student's phone" plays it with the changes.
- **Student:** "Exploring Magnets" in the voice bubble now plays the lesson: a start, six topics, and a last part with doubts, recap and quiz. The one who speaks comes forward, and the waves start there.
- **Repeat** goes back one line. **Explain again** plays a simpler version and returns. After a question the lesson waits; **More time** and **Hear the answer** appear.
- **Say:** "next topic", "open topic 4", "repeat", "I did not understand", "which topic is this", "more time".
- "Listening: no audio lesson yet" shows a chapter without a lesson, read sentence by sentence.

*Not real yet:* the script in `js/lesson.js` was written by hand, not by the AI. The voices are Microsoft Heera and Microsoft Ravi, which come with Windows; the real ones will sound different.
A line changed by the teacher is read by the same voices only if this computer has them (Chrome or Edge on Windows). The app's own voice may also be Heera here, so it can sound like Priya.
The topics are short, about a minute each; the plan aims for 4 to 6. After changing the script, run `lesson-voices.py --all`, then `voice-levels.py`.

**Voice home for one student (the "Voice home for one student (new)" entries):** for a student who is blind or has low vision.

- **Teacher:** Classes → Class 6 – A → Students → Profile, and choose *Standard home* or *Voice home*. It can also be chosen while adding a student. "Save and see the phone" shows Kabir Singh's phone.
- **Student:** after the fingerprint the app opens on one big bubble. It speaks, and a tap anywhere opens the subjects. Everything after that is the same as the voice bubble.
- Back and the home button return to the big bubble. "Open the full app" shows the normal screens; the bubble there leads back.
- Every other student keeps the standard home and the small bubble. The fingerprint is a tap in this mockup.

**Finding a chapter:** Subjects → Science → Exploring Magnets, or straight from Today on Home. The switch at the top of Subjects changes the class; Science Club holds "Food from sunlight".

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

**Only for show:** sign-in accepts anything, and Google and Microsoft are not connected. Changing the password and saving or loading a copy only show a message.

## A chapter from new to published (`review.html`)

A second mockup, for the teacher's website, in the order a teacher does it: add the chapter, upload the file, watch the draft being made, check it (arranged like the student app, in all four languages), approve, build, try it as a student and publish. Double-click `review.html`. The small black control at the bottom jumps between steps and is not part of the design. Nothing in the real studio uses the mockup.

Every step has the same frame: a header in the subject's colour with the seven steps on one line, and one bar at the bottom with going back on the left and the next action on the right. The drawings are original: the app's own, plus new ones in `js/covers.js`. The animations are switched off for people who ask their device for less motion.

**Chapter covers** (`js/covers.js`): each subject has its own set of six drawings in three colours, none of which names a topic. When a chapter is uploaded one is picked at random, choosing drawings the subject has not used first, and it stays with the chapter. The website and the phone screens in the preview (Home, Subject page, chapter page) show the same one. On the class page, the subject tabs show each set, and "Try it: upload a chapter" shows more picks. The student app and the real studio do not do this yet.

Its chapter text and page layouts are in `book/review-data.js` (made from the chapter draft on this computer), so like the page pictures it is not in the repository. A link can open a step directly, for example `review.html#draft`, or `review.html#te/quiz` for the checking screen.
