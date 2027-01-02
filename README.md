# eLearn: every chapter, in the child's language, even offline

A teacher uploads a textbook chapter. eLearn turns it into a lesson in the student's own language: simpler text, audio, a
recorded conversation, a mind map, flashcards and a quiz. **The teacher checks it before any student sees it.** The student
downloads it once and studies it on a low-cost phone, with or without internet.

- **Student app**: web app and Android app
- **Teacher website**: upload, review, publish, answer questions
- **AI pipeline**: turns a chapter into the lesson
- **Server side**: publishes lessons and runs the tutor

## Why

Many children study in a language they are still learning. A textbook chapter in English can be hard to follow, a phone may
have no data for much of the day, and a student who cannot see well cannot use a screen full of small text. eLearn answers all
three: the chapter in the child's language, everything working offline after one download, and screens that can be used by
voice.

## How a chapter travels

```
Teacher uploads a PDF or text file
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

Students sign in with an email address and password from their school, or with Google or Microsoft when the school sets them
up. "Forgot password" sends a link by email. The Android app can also unlock with a fingerprint.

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
  and stays there.

### Asking for help

- **Tutor**: answers from the chapter. It can explain simply, give hints, help with exam revision, or test the student.
  Without internet it shows the saved answers and the closest parts of the chapter.
- **Teacher**: a student sends a question after agreeing to it, and the reply appears in the app.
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

### Comfort and control

Four app languages (English, Hindi, Telugu, Kannada), light and dark, high contrast, text size, line spacing and line length,
wider letters for easier reading, and a calm mode with no movement. A student can save a copy of their work, erase everything
on the phone, or delete their account.

## The teacher website

- **Home** shows what needs the teacher: drafts to review, chapters to finish, questions to answer.
- **Classes and subjects**: classes with sections, textbooks with chapter numbers, students and staff.
- **Add a chapter**: upload a PDF or a text file. The screen shows each step as it happens: reading pages, numbering
  sentences, translating, checking numbers and terms, building the study tools.
- **Review**: correct the text beside the original page, and edit the mind map, flashcards, quiz, glossary and saved answers.
  An English switch helps a teacher check a language they read less well, and uncertain places are marked.
- **Listen**: hear the audio lesson, change lines, and approve it.
- **Languages**: approve each extra language before students get it.
- **Approve, build, preview, publish**: publish to one class or several. Students are told by email.
- **Messages and insights**: answer student questions, and see which sentences confuse the class.
- **Word bank** of glossary terms, and a printable handout with a QR code.
- **Admin**: add people one at a time or from a CSV file. A reviewer role can read without publishing.

A changed chapter is published as a new version. Students then download only the sentences that changed.

## The AI pipeline

The pipeline reads the file, numbers every sentence, translates and simplifies, checks that numbers and terms match the
source, writes the study tools, writes the audio lesson and its other languages, records the audio and packs it all. A pack
lists every file with its hash, and the app checks each one.

The AI is chosen with `LLM_PROVIDER`:

| Provider | Use |
|---|---|
| `gemini` | Google Gemini for text and voices, with your key |
| `local` | Models on your own computer |
| `fake` | A built-in test AI that needs no key, for trying out every screen with sample text. The default |

## What leaves the phone

| Sent | Stays on the phone |
|---|---|
| Sign-in details | Study progress, quiz answers and scores, time studied |
| Questions to the teacher, after the student agrees | |
| A sentence the student marks as confusing | |
| Questions typed to the online tutor | |

## Layout

| Folder | What | Port |
|---|---|---|
| `services/pipeline` | Python, FastAPI: file to draft, approved draft to pack | 8101 |
| `services/studio` | Next.js: teacher website and its API, including sign-in and email | 8102 |
| `services/platform/registry` | Python, FastAPI: checks and serves packs and class lists | 8103 |
| `services/platform/tutor-gateway` | Python, FastAPI: tutor answers, holds the Gemini key | 8104 |
| `services/platform/eval` | Scripts that measure translation and tutor quality | |
| `services/learner` | Vite + React app (IndexedDB, service worker) and the Android project | 5105 |
| `contracts/` | JSON Schemas, OpenAPI files and sample packs: the agreed formats between the parts | |
| `design/` | Colours, sizes and covers shared by the website and the app | |
| `scripts/`, `tools/` | Setup, start and stop, backup, health check, validators | |
| `deploy/` | Templates for a server: Caddy (HTTPS), systemd, Windows Task Scheduler | |

No Docker and no database server: the website keeps its data in an embedded database in `data/studio`.

## Run it (Windows, macOS or Linux)

### 1. Install the tools

Python 3.11 or newer, Node 20 or newer (22 recommended), `ffmpeg` on PATH, and Git.

### 2. Set up and start

In the project folder:

```bash
node scripts/setup.mjs     # installs everything and builds (a few minutes)
npm start                  # starts all five services in the background
```

| Open | Address |
|---|---|
| Teacher website | <http://localhost:8102> |
| Student web app | <http://localhost:5105> |

Other commands: `npm run status` shows what is running, `npm stop` stops it, and `npm run doctor` checks tools, disk and
settings. To watch the output in the terminal, use `node scripts/dev.mjs all` (Ctrl+C stops it). Logs are in `.run/logs/`.
After changing the website or app code, run `npm run build` in `services/studio` or `services/learner`.

### 3. Your first chapter

1. Sign in to the teacher website as `admin@elearn.local` / `elearn-admin` and add a teacher at
   <http://localhost:8102/admin>.
2. Sign in as that teacher, create a class and add students.
3. Open the class, add a chapter and upload a PDF or text file.
4. Review the draft, approve the audio lesson and the languages, then **Approve**, **Build Pack** and **Publish**.
5. Sign in to the student app as a student, download the chapter and study it.

### Use Gemini

1. Create a key in Google AI Studio. Keys stay on the server.
2. Put this in `.env` in the project folder (git ignores it):

   ```
   LLM_PROVIDER=gemini
   GEMINI_API_KEYS=first-key,second-key
   ```
3. Find the models your keys can use, then restart:

   ```bash
   .venv/Scripts/python scripts/gemini_models.py   # macOS and Linux: .venv/bin/python
   npm stop && npm start                           # Windows PowerShell: npm stop; npm start
   ```

A whole chapter takes roughly 1,200 to 1,500 requests. When a key or model reaches its limit, the next one is used; if all are
used up, the job pauses and resumes by itself.

### Offline voices (optional)

Lesson recordings in Hindi, Telugu and Kannada can be made on your own computer with
[Piper voices](https://huggingface.co/rhasspy/piper-voices). Install Piper with
`.venv/Scripts/python -m pip install "piper-tts>=1.4"` and put these voices (`.onnx` and `.onnx.json`) in `data/voices`:
`hi_IN-priyamvada-medium`, `hi_IN-rohan-medium`, `te_IN-padmavathi-medium`, `te_IN-venkatesh-medium`,
`kn_IN-google-medium`.

### Email

Publishing and password reset send email. For Gmail, turn on 2-Step Verification, create an App Password, and set
`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` in `services/studio/.env`. Never commit
that file. Without these settings, the website prints each email in its output.

## The Android app

The student app packaged with **Capacitor 8** (`app.elearn.learner`, Android 7.0 or newer). It adds fingerprint unlock (the
sign-in token is kept in the Android Keystore, never the password), volume-up to open voice, and the phone's Back button.

### Build it

Needs Node 22, JDK 21 and the Android SDK (`ANDROID_HOME`, or `sdk.dir` in `services/learner/android/local.properties`).

```bash
cd services/learner
npm run build
CAP_DEV=1 npx cap sync android          # PowerShell: $env:CAP_DEV="1"; npx cap sync android
cd android && ./gradlew assembleDebug   # PowerShell: cd android; .\gradlew.bat assembleDebug
```

The APK is `app/build/outputs/apk/debug/app-debug.apk`. `CAP_DEV=1` lets the app talk to your computer over plain HTTP. To
share the app, leave it out and build with your server's `https://` addresses in the `VITE_*` settings.

### Run it on a phone

Turn on USB or wireless debugging, start the services, then from `services/learner/android`:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8102 tcp:8102
adb reverse tcp:8103 tcp:8103
adb reverse tcp:8104 tcp:8104
```

The `adb reverse` lines connect the phone to your computer. Run them again whenever the phone reconnects.

## Run it on a server

- Set `STUDIO_MODE=production`, `STUDIO_ORIGIN`, `LEARNER_ORIGIN`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in
  `services/studio/.env`, and serve everything over HTTPS. `deploy/` has the templates.
- Passwords are stored hashed (scrypt), sessions expire, and repeated failed sign-ins are slowed down.
- Chapters added on the teacher website can be downloaded only by signed-in students of that class.
- Back up `data/` with `node scripts/backup.mjs` while the services are stopped.

## Tests

```bash
cd services/pipeline && ../../.venv/Scripts/python -m pytest -q   # also: services/platform/registry, tutor-gateway, eval
cd services/studio  && npx vitest run && npx tsc --noEmit
cd services/learner && npm test                                   # browser tests: stop services, then npx playwright test
.venv/Scripts/python scripts/e2e.py                               # the whole flow across the real services
python tools/validate_contracts.py
```

(On macOS and Linux use `.venv/bin/python`.)
