# eLearn: every chapter, in the child's language, even offline

A teacher uploads a textbook chapter. eLearn turns it into a lesson in the student's own language: simpler text, audio, a
recorded conversation, a mind map, flashcards and a quiz. **The teacher checks it before any student sees it.** The student
downloads it once and studies it on a low-cost phone, with or without internet.

It is built as a hackathon demonstration. It is not a commercial product.

- **Student app**: web app and Android app
- **Teacher website**: upload, review, publish, answer questions
- **AI pipeline**: turns a chapter into the lesson
- **Server side**: publishes lessons and runs the tutor

## Why

Many children study in a language they are still learning. A textbook chapter in English can be hard to follow, a phone may
have no data for much of the day, and a student who cannot see well cannot use a screen full of small text. eLearn tries to
deal with all three: the chapter in the child's language, everything working offline after one download, and screens that can
be used by voice.

## How a chapter travels

```
Teacher uploads a PDF or text file (in English)
        |
AI reads the pages, translates, checks numbers and terms, builds the study tools and writes the audio lesson
        |
Teacher reviews, corrects and approves
        |
Published as a versioned "pack"; the class gets an email
        |
Student downloads it once and studies offline
```

## The student app

### Signing in

Students sign in with an email address and password that the school gives them. Google and Microsoft sign-in appear when the
school sets them up. "Forgot password" sends a link by email. The Android app can also unlock with a fingerprint.

### Finding a chapter

Home shows what to continue and what is new. Subjects lists each class and its textbooks. A bell shows new chapters and
unread replies from the teacher.

### Studying a chapter

Each chapter is a path: **Read, Mind map, Flashcards, Quiz**. A student can open any step at any time.

| Part | What the student can do |
|---|---|
| **Read** | Choose a level: Simple, Standard or the English source. Switch language. Tap a word for its meaning. Look at the original textbook page. Focus on one paragraph at a time |
| **Listen** | Hear the text read aloud, sentence by sentence |
| **Audio lesson** | Hear two speakers, a teacher (Priya Menon) and a student (Ravi), talk through the chapter topic by topic, including common mistakes. The lesson stops to ask questions |
| **Mind map** | See how the ideas of the chapter connect |
| **Flashcards** | Go through the cards and repeat the ones not yet known |
| **Quiz** | Get hints, try an easier question, and practise only the missed ones |

### Practice and progress

- **Daily practice** brings back flashcards and quiz questions, so they are remembered longer.
- **Progress** shows minutes studied, words saved, quiz scores and what is likely remembered. It is worked out on the phone
  and **never sent to anyone**.

### Asking for help

- **Tutor**: answers only from the chapter. It can explain simply, give hints, help with exam revision, or test the student.
  Without internet it shows the saved answers and the closest parts of the chapter.
- **Teacher**: a student can send a question. It is sent only after the student agrees. Replies appear in the app.
- **Report a confusing sentence**: the teacher sees which sentence, not the student's name.

### Voice

A round bubble sits on every page.

- Tap it to open subjects and chapters by voice and to play audio lessons.
- On Android, **hold the volume-up button** to open it without finding it on the screen. A short press changes the volume as
  usual.
- Say things like "open subjects", "continue", "next topic", "explain again", "slower", "open tutor" or "help".
- The voice screens speak the language chosen for the app. English commands work in every language.
- For a student who is blind or has low vision, the school can set the account to start on **Voice home**: one big bubble,
  everything spoken.

The app uses the phone's own speech service to turn speech into text, and on some phones that needs internet. The buttons and
typing always work.

### Comfort and control

Four app languages (English, Hindi, Telugu, Kannada), light and dark, high contrast, text size, line spacing and line length,
wider letters for easier reading, calm mode with no movement. A student can save a copy of their work, erase everything on the
phone, or delete their account.

## The Android app

The Android app is the same student app packaged with **Capacitor 8** (`app.elearn.learner`, minimum Android 7.0, SDK 24). It
adds:

- **Fingerprint unlock.** The sign-in token is kept in the Android Keystore; the password is never stored. The app locks when
  opened and after 2 minutes in the background. Email and password always work as a fallback.
- **Volume-up to open voice**, described above.
- The phone's **Back** button closes panels and goes back a page.

### Build it

Needs Node 22, JDK 21 and the Android SDK (`ANDROID_HOME`, or `sdk.dir` in `services/learner/android/local.properties`).

```bash
cd services/learner
npm run build
CAP_DEV=1 npx cap sync android          # PowerShell: $env:CAP_DEV="1"; npx cap sync android
cd android && ./gradlew assembleDebug   # APK: app/build/outputs/apk/debug/app-debug.apk
```

`CAP_DEV=1` lets the app talk plain HTTP to a computer while testing. For an app you will share, leave it out and build with
`https://` addresses in the `VITE_*` settings.

### Try it on a phone against your computer

Turn on USB or wireless debugging, start the services (below), then:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8102 tcp:8102
adb reverse tcp:8103 tcp:8103
adb reverse tcp:8104 tcp:8104
```

The three `adb reverse` lines let the phone reach the computer. Run them again after the phone reconnects. If they are missing
or the services are stopped, the app says "You are offline" although the phone has internet. Downloaded chapters keep working.

## The teacher website

- **Home** shows what needs the teacher: drafts to review, chapters to finish, questions to answer.
- **Classes and subjects**: classes with sections, textbooks with chapter numbers, students and staff.
- **Add a chapter**: upload a PDF or a text file in English. The screen shows each step as it happens: reading pages,
  numbering sentences, translating, checking numbers and terms, building the study tools.
- **Review**: correct the text beside the original page, and edit the mind map, flashcards, quiz, glossary and saved answers.
  An English switch helps a teacher check a language they read less well. Uncertain places are marked and must be looked at.
- **Listen**: hear the audio lesson, change lines, then **Approve lesson**. A lesson that is not approved is left out of the
  published chapter.
- **Languages**: approve each extra language before students get it.
- **Approve, build, preview, publish**: publish to one class or several. Students with an email address are told by email.
- **Messages and insights**: answer student questions, and see which sentences confuse the class.
- **Word bank** of glossary terms, a printable handout with a QR code, and deleting a chapter or a class.
- **Admin**: add people one at a time or from a CSV file, and remove accounts. There is also a reviewer role that can read but
  not publish.

A changed chapter is published as a new version. Students then download only the sentences that changed.

## The AI pipeline

The pipeline reads the file, numbers every sentence, translates and simplifies, checks that numbers and terms match the
source, writes the study tools, writes the audio lesson and its other languages, records the audio and packs it all. A pack
lists every file with its hash, and the app checks each one.

Three providers can be chosen with `LLM_PROVIDER`:

| Provider | What it does |
|---|---|
| `fake` | No key and no internet. Placeholder text, for development and tests. The default |
| `gemini` | Google Gemini for text and voices. Needs a key |
| `local` | Models on your own computer. Needs the extra packages and model files |

Lesson recordings in Hindi, Telugu and Kannada can also be made on your own computer with offline
[Piper voices](https://huggingface.co/rhasspy/piper-voices): install the `voices` extra of `services/pipeline` and put the
voice files in `data/voices`.

**Prepared chapters.** The pipeline can replay a draft that was written beforehand for one exact file and class, with no AI
call. The demonstration uses this. Such drafts are in `data/`, which is not in this repository.

## What leaves the phone

| Sent | Not sent |
|---|---|
| Sign-in details | Study progress, quiz answers and scores, time studied |
| Questions to the teacher, after the student agrees | Your voice recording: the app keeps none (the phone's speech service may process it) |
| A sentence the student marks as confusing | |
| Questions typed to the online tutor (to Google when a Gemini key is set) | |

The server also counts chapter downloads. With a free Gemini key, Google may use what is sent to improve its products, so do
not send students' personal details.

## Layout

| Folder | What | Port |
|---|---|---|
| `contracts/` | JSON Schemas, OpenAPI files and sample packs: the agreed formats between the parts | |
| `services/pipeline` | Python, FastAPI: file to draft, approved draft to pack | 8101 |
| `services/studio` | Next.js: teacher website and its API, including sign-in and email | 8102 |
| `services/platform/registry` | Python, FastAPI: checks and serves packs and class lists | 8103 |
| `services/platform/tutor-gateway` | Python, FastAPI: tutor answers, holds the Gemini key | 8104 |
| `services/platform/eval` | Scripts that measure translation and tutor quality | |
| `services/learner` | Vite + React app (IndexedDB, service worker) and the Android project | 5105 |
| `design/` | Colours, sizes and covers shared by the website and the app | |
| `scripts/`, `tools/` | Setup, start and stop, backup, health check, validators | |
| `deploy/` | Templates for a server: Caddy (HTTPS), systemd, Windows Task Scheduler | |

No Docker and no database server: the website keeps its data in an embedded database in `data/studio`.

## Run it (Windows, macOS or Linux)

Needs Python 3.11 or newer, Node 20 or newer (22 recommended) and `ffmpeg` on PATH.

```bash
node scripts/setup.mjs     # first time, and again after code changes (takes a few minutes)
npm start                  # all five services in the background
npm run status             # what is running
npm stop                   # stop them
npm run doctor             # check tools, disk, settings and services
```

- Teacher website: <http://localhost:8102>
- Student web app: <http://localhost:5105>
- First sign-in on your own computer: `admin@elearn.local` / `elearn-admin`. Then add teachers and students at
  <http://localhost:8102/admin>.

To watch the output, run `node scripts/dev.mjs all` instead (Ctrl+C stops it). Logs are in `.run/logs/`. After changing the
website or app code, build that part again (`npm run build` in `services/studio` or `services/learner`).

### Use real Gemini

1. Create a free key in Google AI Studio. Keys stay on the server.
2. Put this in `.env` in the root folder (git ignores it):

   ```
   LLM_PROVIDER=gemini
   GEMINI_API_KEYS=first-key,second-key
   ```
3. Run `.venv/Scripts/python scripts/gemini_models.py` to find the models your keys can use, then restart.

When a key or model reaches its limit, the next one is used; a job pauses only when all are used up, and resumes later. A
whole chapter takes roughly 1,200 to 1,500 requests (counted with the test AI), so check your daily limit.

### Email

Publishing and password reset send email. For Gmail, turn on 2-Step Verification, create an App Password, and set
`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` in `services/studio/.env`. Never commit
that file. Without it, the website prints the email in its output.

## Tests

```bash
cd services/pipeline && ../../.venv/Scripts/python -m pytest -q   # also: services/platform/registry, tutor-gateway, eval
cd services/studio  && npx vitest run && npx tsc --noEmit
cd services/learner && npm test                                   # browser tests: stop services, then npx playwright test
.venv/Scripts/python scripts/e2e.py                               # the whole flow across the real services
python tools/validate_contracts.py
```

(On macOS and Linux use `.venv/bin/python`.)

Passing on 2027-01-02: pipeline 140, registry 52, tutor gateway 112, evaluation 7, teacher website 195, student app 209.

## Before using it on a real server

- Set `STUDIO_MODE=production`, `STUDIO_ORIGIN`, `LEARNER_ORIGIN`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in
  `services/studio/.env`, and serve everything over HTTPS (`deploy/` has templates).
- Passwords are stored hashed (scrypt), sessions expire, and repeated failed sign-ins are slowed down.
- Chapters added on the teacher website can be downloaded only by signed-in students of that class. Packs marked as free to
  share can be opened by anyone who has the address.
- Keep keys, keystores, APK files, `.env` files and textbook PDFs out of git (`.gitignore` does this).
- Back up `data/` with `node scripts/backup.mjs` while the services are stopped.

## What has not been done

- A full run with real Gemini from upload to publish. The demonstration uses a prepared chapter and the test AI.
- Textbooks in languages other than English.
- A native speaker's review of the Hindi, Telugu and Kannada text.
- A test with real students, TalkBack, low-end phones, and iOS.
- A release-signed Android app and a deployment on a real server.
- Deciding whether restricted books such as NCERT's may be uploaded and shown to students.
- On a shared phone, signing out leaves progress and messages behind for the next person.

Code comments that name a plan (such as `UI-OVERHAUL-PLAN.md` or "plan 6.12") point to documents that are no longer in the
folder; they are in the Git history.
