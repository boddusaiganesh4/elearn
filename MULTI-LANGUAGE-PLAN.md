# eLearn in four languages: the plan

Status: **being built** (written and updated 2026-12-27). Decisions of that day are in section 10.

## 1. What we want

1. A student picks **one language** in the app's Settings: English, हिन्दी, తెలుగు or ಕನ್ನಡ.
2. The **whole app** changes to it: buttons, menus, the downloaded chapters, the voice screens and the recordings.
3. Downloading a chapter brings **all its languages**, so switching works without internet.
4. A teacher **chooses the languages** for a chapter. Gemini makes them in steps and checks its own work.
5. The teacher **switches between languages**, checks the answers, approves and publishes.
6. First chapter to get all four: **Exploring Magnets**.

## 2. Where we are today

| Part | Today |
|---|---|
| App buttons and menus | English and Hindi only (about 800 lines of text each) |
| Student's choice | Two separate settings: "Chapter language" (English or class language) and "App language" (English or Hindi) |
| A chapter | One class language, plus English if the teacher checked it |
| Exploring Magnets (published) | Text in **Hindi + English**: 94 sentences, 18 pages, 21 cards, 16 quiz questions. One recorded voice lesson, in English only (157 clips) |
| Teacher website | One language for the whole class, picked when the class is made. English is written by AI for checking |
| AI tutor | Its "this is not in the chapter" message exists only in English and Hindi |
| Voice screens | English only |

So for the magnets chapter, **Telugu and Kannada** text is missing, and the voice lesson in Hindi, Telugu and Kannada.

## 3. What stays the same

- English stays available everywhere, and English voice commands keep working in every language.
- The class still has one main language (Hindi for this class). The other languages are added on top.
- Question ids and the correct option are the same in every language. A student who switches language keeps quiz marks, cards and progress.
- Phones with the old app keep working: they ignore the new files.

## 4. The student app

### Settings: one language for everything

```
┌─────────────────────────────┐
│ Language                  ✕ │
│ Buttons, menus and chapters │
│                             │
│ ◉ English                   │
│ ○ हिन्दी          Hindi     │
│ ○ తెలుగు          Telugu    │
│ ○ ಕನ್ನಡ           Kannada   │
└─────────────────────────────┘
```

- Each language is written in its own script, with the English name beside it. No flags: a flag means a country, not a language ([Smashing Magazine](https://smashingmagazine.com/2022/05/designing-better-language-selector)).
- The change happens at once. No restart, no internet.
- The two settings of today become this one.
- The sign-in screen gets the same four choices.
- The ⋮ menu of a chapter can still change the language of **that chapter only**.
- If a chapter does not have the chosen language, it opens in English and says so: "This chapter is not in తెలుగు yet".

### What changes language

| Changes | Does not change |
|---|---|
| Buttons, menus, messages, subject names | Emails (stay English) |
| Chapter title, text (both reading levels), page titles, picture descriptions | The textbook's page pictures (they are photos of the English book) |
| Summary, cards, quiz, mind map, word meanings, ready answers | Messages typed by a student or a teacher |
| The tutor's answers | Names of people |
| Voice screens: words, spoken messages and commands | |
| The recorded voice lesson and the read-aloud voice | |

### Android's own language setting

On Android 13 and newer, we can also list eLearn under **phone Settings → Apps → eLearn → Language** ([Android guide](https://developer.android.com/guide/topics/resources/app-languages)). It is a small extra step, and both places would change the same thing.

### Sound and the voice screens

- The voice screens show and speak the chosen language, and understand commands in it.
- The recorded voice lesson exists **once per language**, with two voices (teacher and student). The app plays the one for the chosen language.
- Recordings are made on this computer with [Piper](https://huggingface.co/rhasspy/piper-voices), an offline voice project: no key, no cost. Telugu and Kannada voices are free to share with credit; one Hindi voice is for non-commercial use only. When the Gemini key is here, the recordings can be made again with Gemini's voices.
- Downloading the lesson brings every language (about 3 MB for each).
- Reading a page aloud uses the phone's own voice, as today.

## 5. The teacher website

The dashboard keeps its look. We add three things.

### a) Choose languages

When making a chapter, and also later on a chapter that already exists:

```
Languages for this chapter
  ☑ हिन्दी  Hindi      (class language)
  ☑ English            (always)
  ☑ తెలుగు Telugu
  ☑ ಕನ್ನಡ  Kannada
  ☐ … other languages
About 45 AI requests for each added language.
                                  [ Create ]
```

"Later" matters: Exploring Magnets is already published. The teacher opens it, adds Telugu and Kannada, checks them and publishes a new version.

### b) Switch and check

A language bar above the tabs that are there today:

```
[ हिन्दी ✓ ] [ English ✓ ] [ తెలుగు ● 3 to check ] [ ಕನ್ನಡ ◌ making 40% ]

 Pages  Text  Glossary  Mind map  Summary  Quiz  Cards  Q&A
 ─────────────────────────────────────────────────────────────
 English (from the book)        │ ಕನ್ನಡ  (click to edit)
 Which end of a magnet points   │ …
 north?                         │
  ✓ The north pole              │  ✓ …
    The south pole              │    …
 ─────────────────────────────────────────────────────────────
 [ Only those to check ]                 [ Approve ಕನ್ನಡ ]
```

- Left: the English. Right: the chosen language. This side-by-side layout is what translation tools such as [Crowdin](https://support.crowdin.com/online-editor/) and [Lokalise](https://docs.lokalise.com/en/articles/14080378-lokalise-vantage-editor) use.
- The correct answer is marked, so the teacher can check answers in every language.
- "Only those to check" shows just the lines the AI was unsure about.
- Saving and approving are separate buttons.
- "Preview" shows the chapter as a student sees it, in that language.

### c) Publish

The publish step lists the languages. Only **approved** ones go to students. The others are named, with the reason ("Telugu: not approved yet").

If the teacher later changes a Hindi sentence or question, the same line in Telugu and Kannada is marked **out of date**. One button remakes only those lines.

## 6. The AI steps (the agentic pipeline)

One run per language. Plain Python inside the pipeline service; no agent framework.

```
 English book text + the teacher's class-language version
        │
 1. Words      agree the chapter's key terms in the new language
        │
 2. Translate  fast model, small batches, both reading levels
        │
 3. Check      code, no AI: nothing missing · numbers, units and formulas
        │      kept · right script · key terms used · quiz options unchanged
        │
 4. Review     a second, stronger model reads it against the English
        │
 5. Fix        only the lines with problems, at most 2 rounds
        │
 6. Flag       whatever is still doubtful goes to the teacher
        │
     Teacher checks → Approve → Publish
```

"Translate, review, fix" is a known method ([Andrew Ng's translation agent](https://cdn.jsdelivr.net/gh/andrewyng/translation-agent@main/README.md)). It costs more requests than translating once. The teacher still has the last word.

**Gemini use.** About 45 requests for each language of this chapter, so about 90 for Telugu and Kannada (more if many lines need fixing). The services already switch between your keys and models, stop at a daily cap (400 by default), and continue where they stopped. Free limits differ by model and change often: check yours in [Google AI Studio](https://aistudio.google.com/docs/rate-limits).

Without keys, the "fake" provider runs the same steps, for tests.

## 7. What changes in the code

| Part | Change |
|---|---|
| Rules for chapter files (`contracts/`) | New optional file per added language, `media/lang.te.json`: the same items and ids as the chapter. `tools/validate_pack.py` checks it is complete |
| Pipeline | New stage `localize.py` (section 6), prompts, a job to add or update a language, writes the files when packaging |
| Teacher website | Language choice, language bar, side-by-side editor, approve per language, publish list |
| Registry | The class list says which languages each chapter has, with its title in each |
| Tutor service | Answers in Telugu and Kannada from those files; its two missing fixed messages |
| App: buttons and menus | `te.json` and `kn.json`, loaded only when chosen, so the app does not get heavier for others |
| App: chapters | Show the chosen language's text (today's English switch, made to work for any language) |
| App: Settings and sign-in | One language choice |
| App: voice screens | Words, spoken messages, commands and the lesson in each language |

The download code needs **no change**: it already fetches every file of a chapter. Each added language is under 0.5 MB.

## 8. Order of work

The keys are not used until everything is built. Until then the Magnets translations are written by hand, and the pipeline reads them in place of Gemini.

1. File rules, pipeline steps, offline recordings.
2. Magnets in Telugu and Kannada; its voice lesson in Hindi, Telugu and Kannada.
3. Teacher website: choose, switch, check, approve, publish.
4. Student app: one language setting, chapters, buttons and menus.
5. Voice screens in all four.
6. Tutor, Android's own language setting, tests, your phone.
7. Then you give the Gemini key and it is tried for real.

**Phone test, 2026-12-27** (motorola edge 70 pro):

- Passed: switching from the app and from the phone's settings; Telugu, Kannada and Hindi voice lessons; a typed Telugu command; a typed English command while in Telugu; a Telugu tutor question (test server, no Gemini).
- Not tried: speaking commands aloud; the teacher website by clicking.
- On this phone, Telugu and Kannada speech needs the internet. Hindi asks once to download its speech pack.

## 9. Risks

- **Nobody has checked the Telugu and Kannada yet.** A person who reads them should check the chapter and the app's button texts.
- Telugu and Kannada words are often longer than English. Some buttons may need more room.
- The offline voices sound less natural than Gemini's.
- The phone may understand spoken Telugu or Kannada commands less well than English, especially without internet.
- Free Gemini limits may pause a run. It continues later.

## 10. Decisions (2026-12-27)

| Question | Decision |
|---|---|
| Languages | English, Hindi, Telugu, Kannada |
| Voice screens and recordings change language too? | Yes |
| Gemini keys | Not now; after everything is built |
| Mockup first? | No |
