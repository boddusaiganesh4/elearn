# Voice learning plan: the bubble, Voice home and audio lessons

Written 2026-12-25. **Built into the real app the same day:** the bubble, Voice home, the tutor by voice, the audio lesson player
and the teacher's Audio lesson tab.

**One chapter has a voice for now:** "Exploring Magnets" (`TestBook.pdf`, all 18 pages). Every other chapter says "Coming soon" on the voice
screens. Its script is `data/pipeline/prepared/exploring-magnets-mockup/lesson.txt`, read aloud with the two Windows voices; no Gemini call was made.

**Still to do:** try it on a real phone (listening, speaking and TalkBack are not checked there), record with Gemini's voices if wanted
(phase 0 and 4), and test with real students (phase 9).

**Everything the student hears and says in this plan is in English.**

## 0. Read this first: build it like the mockup

**Open the mockup before building any screen. It decides how everything looks, moves and sounds.** This plan decides what happens behind it.

### 0.1 The references

| Reference | What it gives | How to open |
|---|---|---|
| [mockups/index.html](mockups/index.html) | Every student screen, clickable, with a list of screens beside the phone | Double-click, then pick a name from the list (0.2) |
| [mockups/teacher.html](mockups/teacher.html) | The teacher website, with additions marked **New** | Double-click |
| [mockups/css/voice.css](mockups/css/voice.css), [voice.js](mockups/js/voice.js), [voice-data.js](mockups/js/voice-data.js) | Exact sizes, movement, sounds, spoken words, colours and drawings | Read them for the values; section 3.5 has the main ones |
| [mockups/js/motion.js](mockups/js/motion.js) | How the app's other screens open and close | |
| [mockups/README.md](mockups/README.md) | What in the mockup is made up | |

### 0.2 Which mockup screen is which part

| Name in the list | Build it as described in | Phase |
|---|---|---|
| **Voice bubble (new)** | | |
| The bubble on Home | 3.1 | 5 |
| Subjects, Chapters | 3.1 | 5 |
| Listening: no audio lesson yet | 3.2 | 5 |
| Not downloaded yet | 3.2 | 5 |
| Saying a command | 3.1, 6 | 7 |
| Tutor; a question; message the teacher; teacher's reply | 3.4 | 8 |
| **Voice home for one student (new)** | | |
| 1 Teacher: a student's profile, add a student | 3.3 | 6 |
| 2 Phone: fingerprint | 3.3 | 6 |
| 3 Voice home, 4 Tap: subjects | 3.3 | 6 |
| Other students: fingerprint | 3.3 | 6 |
| **Audio lesson: Priya and Ravi (new)** | | |
| 1 Teacher: make the lesson, check the lesson, lesson approved | 7.2 | 3 |
| 2 Phone: the lesson begins, A topic, Your turn to think, Explained another way, The quiz at the end | 3.2, 5 | 5 |
| 2 Saying a command | 3.2, 6 | 7 |

### 0.3 How to build from it

1. **Match it closely:** layout, colours, waves, movement, sounds and spoken words. Compare side by side at 360 × 800 and 412 × 915.
2. **Every control must work.** Nothing is there only for show.
3. **Do not copy the mockup's code.** Rebuild it in React with the app's own parts and [tokens.css](design/tokens.css).
4. **Teacher website: add, do not redesign.** The profile choice goes into the page that exists.
5. A screen is finished only with its loading, empty, offline and error states, high contrast, and reduced motion.
6. Where the mockup and this plan disagree, ask.

### 0.4 What the mockup pretends

| In the mockup | In the real app |
|---|---|
| The student's words are picked from a list or typed | The microphone and the phone's speech recognition (section 6). The "Mockup: pick what the student says" text goes away |
| Tutor answers come from a short saved list | Gemini, through the tutor gateway |
| A tap on the drawn fingerprint | The phone's real fingerprint check (`Fingerprint.tsx`) |
| Four subjects, sample chapters, a fake download | The student's own classes and real downloads |
| The lesson's script is written by hand, with topics of about a minute | Written by the AI from the chapter, checked by the teacher, 4 to 6 minutes a topic (section 5) |
| Priya and Ravi are two voices that come with Windows | The voices chosen in the trial (section 6) |
| Kabir, "Good afternoon", Class 6 – A | The student's real name, class and time of day |

### 0.5 What can be built before the Gemini keys arrive

| Without keys | Needs keys |
|---|---|
| Screens for the lesson, **drawn 2026-12-25** (0) | Trial recordings (0) |
| Data formats (1) | Judging and improving the real scripts (2) |
| Script steps, tried with the pipeline's built-in fake AI (2) | |
| Teacher review, with a sample script (3) | |
| Recording and packing code, with the fake AI (4) | The real voices (4) |
| Bubble, player, Voice home and commands (5, 6, 7) | |
| Tutor screens, messages and replies (8) | Live tutor answers (8) |

When the keys are ready, put them in the file `.env` in the main eLearn folder, and restart. The pipeline and the tutor both read them there
([README.md](README.md), "Using real Gemini"):

```
LLM_PROVIDER=gemini
GEMINI_API_KEYS=first-key,second-key
```

Git ignores that file. **Never put a key in the app, in this plan, in a chat or in a commit.**

## 1. The plan in one minute

1. **Voice bubble, for every student.** Tap it, swipe through subjects and chapters, tap to listen.
2. **Voice home, for a student who is blind or has low vision.** The teacher switches it on in that student's profile. After the
   fingerprint, the app opens on one big bubble in the middle. Everything after that is the same.
3. **Audio lessons.** Each chapter becomes a conversation between a **teacher voice** and a **student voice**. It gives the title, says what
   will be learnt, explains one idea at a time with real-life examples, asks questions, clears up doubts and ends with a recap.
4. **Tutor by voice.** Only here is Gemini used live. The student asks questions, sends a message to the teacher and hears replies.

| Part | Needs internet? | Uses Gemini? |
|---|---|---|
| Making an audio lesson (done once, on our server) | Yes | Yes |
| Listening to a downloaded lesson | **No** | No |
| Subjects, chapters and spoken commands | **No**, once the phone's English speech pack is installed | No |
| Tutor | Yes; saved answers work without it | Yes |

## 2. What is already decided

| Decision | Choice |
|---|---|
| Moving around | Bubble → subjects → chapters → audio. Swipe right = next, left = previous, tap = open |
| Hearing the student | The phone's built-in speech recognition first. Moonshine if the trial fails (section 6) |
| Gemini, live | Only inside the tutor |
| Who chooses Voice home | The teacher, in the student's profile |
| Style of the audio | A one-to-one conversation between a teacher and a student |
| How it looks and moves | Like the mockup (sections 0 and 3.5) |
| Teacher voice's name | **Priya Menon**, as in the mockup |

## 3. What the student does

### 3.1 The bubble

- It floats on every student screen. Tapping it opens the subjects.
- Every name is spoken, and every page that opens makes a short sound.
- Every swipe also has a visible button.
- It can be dragged, and settles at the left, middle or right.
- Inside, tapping the bubble listens for **one** command:

| Say | What happens |
|---|---|
| "open subjects", "open chapters" | Goes there |
| "open Exploring Magnets", "open chapter 4" | Opens that chapter. If unsure, it asks *"Did you mean...?"* |
| "next", "previous", "go back" | Same as the swipes and Back |
| "continue", "pause", "start again", "faster", "slower" | Controls the lesson |
| "open tutor" | Opens the tutor |
| "open the full app", "close" | Leaves the bubble. With Voice home, "close" returns to the big bubble |
| "help" | Reads out what can be said |
| "message my teacher" | *"For your teacher, say open tutor first."* |
| Anything not understood | Says so, and repeats the main choices. Nothing is changed |

### 3.2 While a lesson plays

| Touch | Say | What happens |
|---|---|---|
| Tap | "pause", "continue" | Pause or carry on |
| Swipe right or left | "next chapter", "previous chapter" | Change chapter |
| Double tap | "start again" | Start this chapter again |
| Tap the sound wave | | Jump to that place |
| **New:** arrows beside the topic name | "next topic", "previous topic", "open topic 4" | Move between the topics of the chapter |
| **New:** Repeat | "repeat that" | Hear the last exchange again |
| **New:** More time, Hear the answer (while the lesson waits) | "more time", "hear the answer" | Wait 8 seconds longer, or go on |
| | "which topic is this" | Says the topic's number and name |
| **New:** Explain again | "I did not understand" | Hear a second, simpler explanation, already recorded, so it works offline |

The app remembers the topic and line where the student stopped.

### 3.3 Voice home

1. The teacher opens Class → Students → Profile and picks **Voice home**, or picks it when adding the student.
2. The student's phone receives the setting the next time it is online, and keeps it for offline use.
3. After the fingerprint: one big bubble, and *"Welcome back. Tap anywhere to start."*
4. A tap anywhere opens the subjects. Back and Home always return to the big bubble.
5. "Open the full app", said or tapped (a button at the top of the big bubble screen), shows the normal screens for a parent or teacher who
   is helping.

**The first sign-in still needs an email and password.** A blind student may need help with that step once.

### 3.4 The tutor

- Questions are answered from the chapter. If the answer is not there, the tutor offers to ask the teacher.
- *"Tell my teacher..."*: the app reads the message back and sends it **only after the student says yes**. The app checks the "yes", not Gemini.
- *"Did my teacher reply?"*: the app reads the replies stored on the phone. They are not sent to Gemini.
- *"Close tutor"* is handled by the app, so it always works.

### 3.5 The look and movement, with the mockup's values

**The idea:** one scene for everything. A drawn object floats on a sea, and the sea moves with how loud the voice really is.

| Part | Value in the mockup |
|---|---|
| Bubble | 68 px floating, 78 px inside, up to 184 px while listening. On Voice home about 80% of the screen width, 360 px at most, slowly "breathing" |
| Opening | The scene grows as a circle out of the bubble, and shrinks back into it on closing |
| Subject → chapters | The subject's object grows towards you and fades, and the chapters rise out of it. Back is the reverse |
| Swiping | The object, title and colour follow the finger. A swipe past about a third of the screen, or a quick flick, moves one card. The ends pull back |
| Sea | Two layers behind the object and two in front. Loud moments start in the middle and travel outwards |
| Words | Each word lights up as it is spoken |
| Place in the chapter | A row of bars made from the real loudness of the recording; tap or drag to jump |
| Play button | 84 px, and changes shape between play and pause |
| Buttons | At least 48 px; main ones 52 to 84 px |
| Double tap | The second tap must come within 270 ms |

| Subject | Sky | Sea | Accent |
|---|---|---|---|
| Science | `#0b7d63` | `#04382d` | `#ffd257` |
| Mathematics | `#2b5be0` | `#0c1d5e` | `#ff9d6b` |
| English | `#bf2c59` | `#520a27` | `#ffd36b` |
| Social Science | `#b04c0b` | `#4b1d03` | `#7fe0ef` |
| Voice home | `#0b1636` | `#050b1e` | `#ffd257` |

Real classes can have other subjects, so each needs a colour set and a drawing, with a general one for the rest.

**Sounds:** page opens (three rising notes), next card (a tiny tick), listening (two rising notes), heard you (one soft note), message sent
(three quick notes), closing (two falling notes), end of the list (a low thud).

**Reduced motion:** things change place without moving, and the sea stays nearly still. **High contrast:** black background, white outlines.

**In the lesson player:**
- Priya (gold, `#ffd257`) and Ravi (light blue, `#8fd0ff`) float on either side of the object. The one who speaks grows and rises, and the
  waves start there. The name stands above the words.
- The bars for the current topic use the speaker's colour, so the conversation can be seen. Above them, one mark for each part of the lesson.
- After a question the sea goes calm, the screen says *"Your turn to think"*, and a ring around the play button shows the time left.
- Two more sounds: a short tune when a lesson begins, and two soft notes when it is the listener's turn.

## 4. What the research says about audio lessons

| Finding | How strong is it for us? | What we do |
|---|---|---|
| Students who watched a tutor **talking with a student** learned more than those who watched a lecture. The student in the video asked questions and made mistakes, which made the watchers think more. [1] | Good study, but **college students**, on video, watching in pairs | Use a conversation, and let the student voice be wrong sometimes |
| Radio lessons for schools have used characters, short questions and **pauses for the child to answer** for decades. Classes using them scored about **0.5 standard deviations** higher on average. The example script pauses for 3 seconds. [2] | Closest to our age group, but a **teacher was in the room** | Ask often, and leave a real silence to answer in |
| Speech disappears as soon as it is said. Long, difficult spoken text overloads memory; shorter pieces work better. [3] | Includes one very small primary-school study (24 children). **No exact number of minutes was found** | Short topics, one idea at a time, easy to repeat |
| A friendly, conversational style helped learning in most tests. It seems to help beginners most and to fade in long lessons. [4] | From search summaries of the research; the books were not read in full | Say "you" and "we"; keep it short |
| In a university course, AI podcasts, FAQs and study guides **checked by a person** went with better marks, mostly for the weakest students. [5] | 170 university students; the average gain was not stable in every check | **A teacher approves every script** |
| 222 high-school students heard lessons written by AI and spoken by Gemini voices. Teacher-with-student and student-with-student were rated slightly above two experts talking. The common complaint was **unnatural speech**. [6] | Same method as ours, but it measured opinions, **not learning** | Teacher + student format; test how natural the voices sound |
| AI podcasts tend to slide into **American** examples and accents, whatever the text. [7] | One researcher's analysis | Tell the AI to use Indian daily life, and have the teacher check it |
| For blind learners: say what kind of picture it is, give a one-line summary, then details in a fixed order. Be brief and use exact words. [8] [9] | Written guidance from specialists | Every picture that matters is described in the conversation |

**What we did not find:** any study of two-voice AI lessons with Indian school students, or with blind students of this age. That is why
phase 0 is a trial and phase 9 tests with real students.

## 5. The audio lesson

### 5.1 The two voices

| Voice | Name in the lesson | Who they are |
|---|---|---|
| Teacher | **Priya Menon** (the script says "Priya"; Ravi says "Teacher") | Warm, patient, never in a hurry. Explains with things the student can touch or hear at home |
| Student | **Ravi** | Curious and the same age as the listener. Asks what the listener is probably wondering. Sometimes gets it wrong |

- **Priya Menon** is the teacher already used in the mockup, the sample classes and the tutor chat, so the student meets one teacher everywhere.
- The voice is made by a computer. It is **not a recording of a real person**, and the lesson's information page says so (section 9).
- The two voices must sound clearly different, because a listener cannot see who is speaking.
- Ravi is never made fun of. A wrong idea is met with *"Good thinking. Let's test it."*

### 5.2 The shape of a chapter

| Part | About how long | What happens |
|---|---|---|
| **1. Title** | 15 s | A short tune. *"Science, chapter 4. Exploring Magnets."* |
| **2. Hook** | 30 s | A small story or puzzle from daily life |
| **3. What you will learn** | 45 s | Three to five things in plain words, and how many topics there are |
| **4. Topics, one by one** | 4 to 6 min each | Section 5.3 |
| **5. Clearing doubts** | 2 min | Ravi asks the questions students get wrong most often |
| **6. Recap** | 1 to 2 min | Ravi says the main ideas in his own words, and Priya corrects or adds |
| **7. Quick check** | 2 min | Three to five questions with time to answer |
| **8. What next** | 15 s | *"Say open tutor to ask me anything, or swipe right for the next chapter."* |

A chapter with six topics is about **30 to 40 minutes**. Nobody has to hear it in one go: every topic makes sense on its own and ends at a
natural stopping place. These lengths are our own starting point, not from a study. The trial decides.

### 5.3 The shape of one topic

Your order (explain, then examples, then questions, then clear the doubts) is the core. The research adds the wrong idea and the pauses.

1. **Signpost.** *"Topic 2 of 6. The two ends of a magnet."* Without a screen, this is how the listener knows where they are.
2. **Ask first.** One question to make the listener curious.
3. **Explain one idea.** Priya uses two or three short sentences at a time, then Ravi reacts.
4. **Real-life example.** Something from home, school, the kitchen, a bus or cricket. Better still, something the student can try.
5. **Ravi's wrong idea.** A mistake many students make. Priya does not just say "no"; they test it together.
6. **Check question and pause.** *"What do you think? I will wait."* About 4 seconds of silence, then the answer **and the reason**.
7. **Say it back.** Ravi sums up in one sentence.
8. **Bridge.** One line that leads to the next topic.

Each topic also gets an **"Explain again"** part of 45 to 60 seconds: the same idea with simpler words and a different example.

### 5.4 Example: one topic

Written for this plan. It is not from the textbook.

> **PRIYA:** Topic 2 of 6. The two ends of a magnet. Ravi, if you roll a bar magnet in iron pins, where do most of the pins stick?
>
> **RAVI:** Everywhere? The whole thing is a magnet.
>
> **PRIYA:** That is what most people guess. What do you think, listener? The middle, the ends, or everywhere?
>
> *(pause, 4 seconds)*
>
> **PRIYA:** They crowd at the two ends. Only a few hold on in the middle. The pull is strongest at the ends, and we call those ends poles.
>
> **RAVI:** So a magnet has two poles. Like the two ends of a cricket pitch?
>
> **PRIYA:** Nice picture. And they have names. Hang a magnet from a thread so that it turns freely, and one end settles towards the north. That
> is the north pole. The other is the south pole.
>
> **RAVI:** Then I have an idea! If I cut the magnet in the middle, I get one piece that is only north and one that is only south.
>
> **PRIYA:** Good thinking. Let's test it. Imagine the magnet is a long bar of chocolate, and you snap it in two. Now you dip each piece in the pins.
> What will you see?
>
> *(pause, 4 seconds)*
>
> **PRIYA:** Each piece has pins at both of its ends. Each piece is a full magnet, with its own north and its own south.
>
> **RAVI:** Even if I snap it again?
>
> **PRIYA:** Even then. You never get a north pole alone. The poles always come in pairs.
>
> **RAVI:** So a magnet pulls hardest at its two poles, and every piece of a magnet has both.
>
> **PRIYA:** Exactly. Now, how can a magnet tell you which way to go? That is our next topic.

**Why this works:** it asks before it tells, the wrong idea is a real one, the examples are familiar, and nothing needs to be seen.

### 5.5 Writing rules (these go into the AI instructions)

**Truth**
1. Every fact comes from the approved chapter, and every line lists the paragraphs it came from.
2. Real-life examples may come from outside the chapter. They are marked `example`, and **the teacher sees each one**.
3. Cover every important idea in the chapter. If something is left out, tell the teacher.

**Words**

4. Short sentences: aim for under 15 words. One idea in each.
5. At most 3 sentences before the other voice speaks.
6. Explain a new word the first time it is used, then use it again soon.
7. Words that suit the student's class. No jokes that need a picture or a foreign TV show.
8. Indian daily life: names, food, money, places, weather, games. Nothing that assumes the family is rich, or belongs to one religion.

**For the ear**

9. Never say *"as you can see"*, *"look at this"* or *"the picture above"*.
10. Pictures: say what kind it is, one line for the whole, then the details from left to right or top to bottom. Leave out decoration.
11. Equations: use the step-by-step `spoken` text the chapter already has, never the symbols.
12. Lists: say how many first. *"There are three. One..."*
13. Write numbers and units as they are spoken: *"twenty centimetres"*.

**Kindness**

14. No scolding and no *"that's easy"*. No fake excitement such as *"Wow, amazing!"* in every line.
15. Do not suggest anything unsafe to try at home: no mains electricity, flames, medicines, or small magnets near the mouth.

## 6. Technology

| Job | Choice | Why |
|---|---|---|
| Writing the script | Gemini, through the pipeline's existing text models | Already there, with retries and key rotation |
| The two voices | **Gemini speech** (`gemini-3.8-flash-lite-tts`, already the default in `services/pipeline/app/config.py`), one ready-made voice for each speaker | Google offers 30 ready-made voices and allows up to 2 speakers in one request. Its guide advises one request for each turn, which suits our one-file-per-line design [10] |
| Voices if Gemini does not suit us | Try Dia2 (two English speakers) or Kokoro (one voice at a time) on our own computer | Open models, reported as Apache 2.0. **Check the licences and quality before relying on them** |
| Playing | The app's existing audio player and Opus files | Already works offline |
| Hearing commands | The phone's built-in recognition in on-device mode, through the installed `@capgo/capacitor-speech-recognition` | Already in the app |
| Hearing, second choice | Moonshine Small, English | One test had it far better in noise (8.9% of words wrong against 27.1%), but it needs 224 MB and about 750 MB of memory [11] |
| Reading names and menus aloud | The phone's own English voice | Works offline, no download |

**Limits of the phone's built-in recognition**
- Our plugin only allows the on-device mode from **Android 13**.
- The English speech pack may need one download, and US and Indian English are separate packs.
- The plugin can report English as available when the pack is not installed yet, so the app must handle that.
- On-device mode cannot use Android's own pop-up. `services/learner/src/components/voice.ts` uses that pop-up today.

**To test, not assume:** Google's speech page does not list Indian English by name. Whether the voices can sound naturally Indian must be
judged by listening.

### 6.1 What a lesson costs and weighs

For a lesson with 30 minutes of speech. Calculated from Google's published prices: 25 audio tokens a second. [12]

| | Until 31 Dec 2026 | From 1 Jan 2027 |
|---|---|---|
| Flash-Lite voices | about $0.27 | about **$0.54** |
| Flash voices | about $0.41 | about $0.81 |

- Batch mode costs half. Writing the script costs extra, and so does every line that is recorded again.
- There is a free tier, but on it Google may use what we send to improve its products, and people may read it.
- Size: about **5.4 MB** for 30 minutes at today's quality (24 kbps).
- It is paid once per chapter, not per student.

## 7. How a lesson is made

```
Approved chapter text
   │
   1 PLAN      Gemini lists the topics, the ideas in each, the likely wrong idea and an example
   2 WRITE     One topic at a time, as lines for Priya and Ravi
   3 CHECK     Automatic checks (7.1); a failed topic is written again once, then flagged
   4 TEACHER   Reads, listens, edits, approves
   5 RECORD    One small sound file for each line
   6 PACK      Goes out with the chapter when the teacher publishes
```

**The lesson is written from the checked English chapter.** Today a chapter carries English only when the teacher has checked it. Until then
no lesson can be made, so the screen should say *"Check the English first."*

**Two gaps in today's reading that matter for a blind student,** worth fixing even before lessons exist:
- English chapters have no recorded audio (`services/learner/src/routes/Chapter.tsx`). The phone's own voice reads them.
- The reader skips picture descriptions and reads the raw equation text, although the chapter already holds a long description for pictures
  and a `spoken` version for equations.

The lesson is made **after** the teacher has corrected the chapter, so mistakes are not repeated in audio. If the text changes later, the
topics that used it are marked out of date. The English chapter text already works this way (`stale` and `checked`).

**One file per line, not one long recording.** A teacher can fix one sentence and only that line is recorded again; finished clips are
reused by the cache in `services/pipeline/app/stages/audio.py`; the words can light up; and the app itself makes the silences, so a student
can ask for longer ones. The risk is that lines recorded separately sound less like one conversation. **The trial compares both ways.**

### 7.1 Automatic checks

| Check | If it fails |
|---|---|
| Every line has a speaker, and every factual line names a real paragraph | Write again |
| Numbers, names and units match the chapter | Flag for the teacher |
| Every key idea and glossary word is covered | Flag, naming what is missing |
| Banned phrases such as "as you can see" | Write again |
| Sentence length, turn length and topic length | Write again |
| Every topic has an example, a wrong idea that gets corrected, and a question with a pause | Write again |
| A wrong idea is never left uncorrected at the end of a topic | **Blocks approval** |
| A second AI pass: does any line say something the chapter does not? | Flag for the teacher |
| After recording: silent or cut-off clips, or a length that does not fit the words | Record again |

### 7.2 What the teacher sees

A new **Audio lesson** part in the chapter's review, next to today's Audio tab. It lists the topics, and each line shows who speaks, the text,
a play button and its source paragraph.

- Edit, remove (with undo) or add a line. Record one line again. Change how long the lesson waits after a question.
- Examples and wrong ideas are marked, so they are quick to check. Anything not in the chapter must be accepted first, and an idea the lesson
  left out is offered as a ready line.
- **Approve lesson** is separate from approving the chapter. A chapter can be published without a lesson.
- Until a lesson is approved, the app reads the chapter aloud sentence by sentence, as it does today. In English that is the phone's own voice.

This follows the rule for the teacher website: **add, do not redesign**.

## 8. Changes in the code

### 8.1 The lesson file

```json
{
  "schemaVersion": "1.0",
  "chapterId": "ch4-magnets",
  "language": "en",
  "speakers": { "teacher": "Priya Menon", "student": "Ravi" },
  "topics": [
    {
      "id": "t02",
      "title": "The two ends of a magnet",
      "lines": [
        { "id": "t02.l01", "speaker": "teacher", "kind": "signpost", "text": "Topic 2 of 6. The two ends of a magnet.",
          "paragraphIds": ["p009"], "file": "audio/lesson.t02.l01.opus", "durationMs": 3400 },
        { "id": "t02.l03", "speaker": "teacher", "kind": "question", "text": "What do you think, listener?",
          "paragraphIds": ["p009"], "pauseAfterMs": 4000, "file": "audio/lesson.t02.l03.opus", "durationMs": 1600 }
      ],
      "again": []
    }
  ]
}
```

`kind` is one of: signpost, explain, example, wrong_idea, correction, question, answer, picture, recap, bridge.

> **Important: the lesson index must be stored as `media/lesson.json`.** Phones that already have the app refuse a whole chapter if it
> contains a file name they do not know (`PATH_RE` in `services/learner/src/sync/install.ts`). `lesson.json` at the top level would break
> them. Names under `media/` and `audio/` are accepted. The tracks also cannot go into `audio.json`, whose format allows only sentence files.
> Older apps will download the lesson clips with the other audio but not play them.

### 8.2 Service by service

| Where | Change |
|---|---|
| `contracts/` | New `lesson.schema.json`. Draft gains an optional `lesson`. `Me` and the student list gain an optional `home: standard or voice`. Changelog, and a new test pack with a lesson |
| `tools/validate_pack.py` | Check the lesson: ids, paragraphs, files, order |
| `services/pipeline` | Prompts `lesson_plan.md`, `lesson_topic.md` and `lesson_check.md`; new `stages/lesson.py`; a voice for each speaker (today `_tts` in `gemini.py` always uses "Kore"); record the lesson in the build job |
| `services/studio` | `home` on the user (`src/db/schema.ts`), changed only by that student's teachers or an admin; Profile dialog and column; Audio lesson review; routes to make, edit and approve a lesson |
| `services/platform/registry` | No change expected. **Voice home must never appear in the public class index** |
| `services/platform/tutor-gateway` | A first step that tells apart a question, a message, "any replies?" and leaving. Update it **before** the app |
| `services/learner` | Bubble, subject and chapter cards, lesson player, Voice home, commands, listening without the pop-up |

Release order, as before: contracts, registry, studio and pipeline, tutor gateway, app.

### 8.3 Things to watch in the app

- **App size.** The app's code was already over its limit when last measured (170 KB against 150 KB). Keep the drawings small, and measure.
- **Back button.** `lib/backButton.ts` closes the topmost dialog first, so Back inside the bubble needs its own handling.
- **One voice at a time.** The lesson, the app's own voice, the microphone and TalkBack must not talk over each other.

## 9. Privacy and rules

1. **Gemini and children: settle this before real students use it.** Google's terms, effective 23 March 2026, say apps using the API must not
   be directed at, or likely to be used by, people **under 18**. [13]
   - **Tutor:** students use it live, so the rule clearly matters. It appears to affect the tutor we already have too.
   - **Audio lessons:** made by the teacher's side in advance, and students only receive sound files. That looks different, but the terms do
     not say so clearly. **Ask Google or a lawyer.**
2. **Voice home says something about a child's health.** Only that student's teachers and the school may see it. Keep it out of logs, reports,
   the public class index and anything sent to Gemini.
3. **The student's voice** is turned into text on the phone in on-device mode, and we do not store recordings. Tutor questions go to Google as text.
4. **Textbooks.** A lesson made from a book that may not be republished follows the same limits as its chapter.
5. **Say it is AI.** The lesson's information page says the voices are made by a computer and the script was checked by a teacher.

## 10. Build order

Each phase ends with something that can be checked. **For every screen, that includes looking the same as its mockup screen (0.2).**

**While we wait for the Gemini keys, the order is:** 1 → 5 → 6 → 7, with 2, 3 and 4 built on the fake AI. The trial
recordings, real scripts and live tutor follow when the keys arrive.

| Phase | What | Finished when |
|---|---|---|
| **0. Trials** | (a) One topic recorded three ways: line by line, both voices in one request, and one voice only. (b) Phone recognition: 30 commands in airplane mode, quiet and noisy, on real phones. (c) The under-18 question. (d) Mockups of the audio lesson player and the teacher's Audio lesson part: **done** | A few students and a teacher have listened, and you have chosen |
| **1. Contracts** | Lesson format, `home` setting, test pack | The checker passes, and the app version now in use still installs the test pack |
| **2. Script** | Plan, write and check stages | Exploring Magnets gives a full script, and a teacher finds no wrong fact left unflagged |
| **3. Teacher review** | Audio lesson part, edit and approve | A teacher can finish one chapter without help |
| **4. Recording** | Two voices, caching, packing | Changing one line records only that line |
| **5. Bubble and player** | Cards, swipes, waves, lesson player | Matches the mockup, runs smoothly, and works in airplane mode on a real phone |
| **6. Voice home** | Teacher setting, big bubble after the fingerprint | The setting reaches the phone and stays when offline |
| **7. Commands** | On-device listening | At least 9 of 10 commands are right in a quiet room, and a wrong guess never sends or deletes anything |
| **8. Tutor by voice** | Questions, messages and replies | No message is ever sent without a "yes" |
| **9. Real students** | Section 11 | Problems found are fixed and tested again |

Phases 2 to 4 (lessons) and 5 to 6 (bubble and Voice home) can go on side by side after phase 1. Phase 5 starts with today's
sentence-by-sentence reading, and plays the conversation once lessons exist.

## 11. How we know it works

- **Learning, not only liking.** Each student gets 5 questions before and after a topic. Compare the two-voice lesson with today's plain reading.
- **Blind and low-vision students** try the whole path with TalkBack on and off: fingerprint, choosing, listening, a command, a message.
  A special educator should help plan this.
- **Teachers** record how long a script takes to check, and how many lines they change.
- **Listening:** where students stop, and which topics they repeat, only for students who agreed to share progress.
- **Sound:** ask "who is speaking now?" at random points. If listeners are unsure, the voices are too alike.

## 12. Risks

| Risk | What we do |
|---|---|
| The AI says something wrong in a confident voice | Source for every line, automatic checks, teacher approval |
| Students remember Ravi's wrong idea instead of the right one | Correct it at once, and repeat the right idea at the end of the topic |
| The voices sound robotic, or not Indian | Trial first; other voices ready to try |
| Lessons are too long | Short topics, remembered place, "next topic" |
| Checking takes teachers too long | Mark only what needs attention; a chapter can go out without a lesson |
| Older or cheaper phones cannot recognise speech offline | Every command also has a button; Moonshine as second choice |
| The free limit runs out while recording | Recording already continues where it stopped |

## 13. Questions for you

1. **Do other students keep the small bubble?** The mockup assumes yes.
2. **Do all students get the audio lesson,** or only those with Voice home? I suggest all: making it costs the same.
3. **What if a class has a different teacher?** The plan uses Priya Menon in every lesson. The other choice is each class's own teacher's name, but
   then that teacher must agree, and every line that says the name is recorded again for each class.
4. **Which Android versions do your students' phones have?** Below 13, the phone's own offline recognition will not work with our plugin.
5. **Is 4 to 6 minutes per topic right?** Decide after hearing the trial.
6. **Does "swipe right for next" feel natural?** Most phone apps go the other way.

**Next step, no keys needed:** listen to the whole magnets lesson in the mockup and say what to change. Then phase 1, the data formats.
**When the keys arrive:** record that same topic three ways and listen.

## 14. Sources

Checked on 2026-12-25.

| # | Source | How much was read |
|---|---|---|
| 1 | [Chi, Kang and Yaghmourian 2017, why students learn more from dialogue videos](https://education.asu.edu/sites/g/files/litvpz656/files/lcl/why_students_learn_more_from_dialogue.pdf) | Full text |
| 2 | [World Bank, Interactive Radio Instruction toolkit](https://documents1.worldbank.org/curated/en/288791468035958279/pdf/357420AFRHD0521lkit1nov10501PUBLIC1.pdf) | Searched for design rules and results |
| 3 | [Leahy and Sweller 2011](https://www.semanticscholar.org/paper/Cognitive-load-theory,-modality-of-presentation-and-Leahy-Sweller/162dc4015b5596253ddaa325cd6de805a06e25b0) and [2016](https://link.springer.com/article/10.1007/s11251-015-9362-9), spoken text and memory | Search summary only |
| 4 | [Mayer, personalization and voice principles](https://www.cambridge.org/core/books/multimedia-learning/personalization-voice-and-image-principles/97F9B31362E6491806A4718FECCADE3D) | Search summary only |
| 5 | [Dang and Nguyen 2026, verified AI study materials](https://arxiv.org/abs/2610.07097) | Abstract |
| 6 | [Watanabe and others 2026, AI-written, AI-spoken dialogue lessons](https://arxiv.org/abs/2608.20822) (not peer reviewed) | Part of the paper, the rest as a summary |
| 7 | [Rettberg, AI podcasts and cultural mistranslation](https://arxiv.org/abs/2511.08654) | Abstract |
| 8 | [NCAM, guidelines for describing STEM images](https://wgbh.org/guidelines-for-describing-stem-images) | Full page |
| 9 | [EQui-T, audio description of images for blind learners](https://static.uni-graz.at/fileadmin/_files/_cooperation_sites/_equi-t/FAQs_Recommendations_Short_Checklist_AlleSprachen_Maerz2026/24.03._Recommendations_Gesamt_und_einzelne_Dimensionen/EN_03.2026_Recommendations/EN_4.3.1_Recommendations_blind_learners_Audio_description_for_images.pdf) | Most of it |
| 10 | [Google, Gemini speech generation](https://ai.google.dev/gemini-api/docs/speech-generation) | Most of the page, the rest as a summary |
| 11 | [Speech recognition test on a Xiaomi phone](https://github.com/davamix/ondevice-streaming-asr-bench) | One developer, one phone; part read, the rest as a summary |
| 12 | [Google, Gemini API prices](https://ai.google.dev/gemini-api/docs/pricing) | Speech prices, as a summary |
| 13 | [Google, Gemini API terms](https://ai.google.dev/gemini-api/terms) | Full page |

The details on Dia2 and Kokoro come from third-party articles found in a search, not from the projects' own pages.
