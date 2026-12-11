# eLearn: every chapter, in every child's language, for every ability, even offline

**GHCI 27 Hackathon · Problem Statement 2: Accessible Learning**

## The problem
Learning material assumes a student who can see, reads fluently and has good internet. A blind Hindi-medium student waits weeks, often forever, for an audio chapter. 21 lakh+ children with disabilities attend school (UDISE+ 2024-25), yet many learning apps assume sight, fast internet and costly phones. Reading is a wider barrier: only 23.4% of Class 3 children in government schools can read a Class 2 text (ASER 2024). NEP 2020 asks for mother-tongue learning, but teachers lack time to rewrite textbook chapters.

## Who we are building it for
- **Learner group:** visually impaired (blind and low-vision) students in Classes 6–10 at Hindi-medium government schools, often sharing a cheap Android phone with patchy data.
- **Barrier:** textbooks are not available in accessible, spoken form in their language.
- It also helps struggling readers, first-generation learners and their teachers.

## The solution
eLearn uses GenAI to turn any textbook chapter into an accessible, offline learning pack, with the teacher always in control. Students use a **web app** or an installable **Android mobile app**; teachers use a web studio. Hindi first; more Indian languages after native-speaker checks.

## How it works
1. **Upload.** The teacher uploads a chapter PDF. GenAI creates, in the class language: three reading levels, AI voice for every sentence, diagram descriptions, a summary, worked examples, a glossary, a mind map, flashcards, a quiz and offline Q&A.
2. **Review.** Teachers check risky sentences first; a second teacher approves.
3. **Publish.** Students sign in and download a small, tamper-checked pack once; updates fetch only changes.
4. **Learn offline.** Once downloaded, chapters work without internet: students read or listen at their level, explore mind maps, take quizzes and review at their own pace. A GenAI tutor answers only from the chapter, with citations, and asks questions back.
5. **Improve.** Insights show confusing sentences and student questions, with AI-drafted replies; teachers fix and republish.

## Built for visually impaired students
- Voice-only mode: study entirely by listening.
- WCAG 2.2 AA; fully usable with TalkBack and NVDA screen readers.
- Mind maps become a spoken outline; equations are read step by step; teacher-checked AI descriptions for every diagram.
- Voice questions; large text and high contrast for low vision; text doubles as captions for deaf learners.

## What makes it different
Unlike chatbots, our AI never teaches from memory: every sentence and answer traces to a teacher-approved chapter. One pack serves sighted, low-vision and blind students.

## Responsible AI and privacy
Human approval before publishing; no student identity sent to AI; progress stays on the phone unless shared; insights hide groups under five.

## Technical approach and scale
Next.js teacher studio → Python GenAI pipeline (Gemini) → pack registry → offline-first student app. Content generation runs once per chapter, so cost grows with chapters, not students; one chapter serves whole classes across schools.
