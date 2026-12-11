# eLearn: every chapter, in every child's language, for every ability, even offline

**GHCI 27 Hackathon · Problem Statement 2: Accessible Learning**

## The problem
Only 23.4% of Class 3 children in government schools can read a Class 2 text (ASER 2024). NEP 2020 asks for mother-tongue learning, but teachers lack time to rewrite textbook chapters. 21 lakh+ children with disabilities attend school (UDISE+ 2024-25), yet many learning apps assume sight, fast internet and costly phones.

## Who we are building it for
- **Students** in Classes 6–10 at government and low-fee schools: first-generation learners, struggling readers, and **visually impaired (blind and low-vision) students**, often sharing a cheap Android phone with patchy data.
- **Teachers** and **school admins**.

## The solution
eLearn uses GenAI to turn any textbook chapter into an accessible, offline learning pack, with the teacher always in control. Students use a **web app** or an installable **Android mobile app**; teachers use a web studio. Hindi first, then Kannada, Tamil and Telugu after native-speaker checks.

## How it works
1. **Upload.** The teacher uploads a chapter PDF. GenAI creates, in the class language: three reading levels, audio for every sentence, diagram descriptions, a glossary, a mind map, flashcards, a quiz and offline Q&A. Every sentence links to its source paragraph.
2. **Review.** Teachers check risky sentences first (changed numbers, missing sources); a second teacher approves.
3. **Publish.** Students sign in with school-issued email and password and download a small, tamper-checked pack once; updates fetch only changes.
4. **Learn offline.** Once downloaded, chapters work without internet: students read at their level, listen, explore mind maps, take quizzes and do spaced-repetition review. A GenAI tutor answers only from the chapter, with citations, and asks questions back.
5. **Improve.** Insights show confusing sentences, missed quiz items and student questions, with AI-drafted replies; teachers fix and republish.

## Built for visually impaired students
- AI voice for every sentence, and a voice-only mode to study entirely by listening.
- WCAG 2.2 AA; fully usable with TalkBack and NVDA screen readers.
- Mind maps become a spoken outline; equations are read step by step; teacher-checked AI descriptions for every diagram.
- Voice questions; large text, high contrast and calm mode for low vision.

## What makes it different
Unlike chatbots, our AI never teaches from memory: every sentence and answer traces to a teacher-approved chapter. One pack serves sighted, low-vision and blind students.

## Responsible AI and privacy
Grounded answers, human approval before publishing, no student identity sent to AI, progress kept on the phone unless shared, and insights hide groups under five.

## Technical approach
Next.js teacher studio → Python GenAI pipeline (Gemini) → pack registry → offline-first student app storing chapters on the phone. One low-cost server; content generation runs once per chapter, so cost grows with chapters, not students.

## Impact and scale
One approved chapter serves a whole class and can be shared across schools; new languages reuse the pipeline. A pilot will measure comprehension, retention, quiz accuracy, teacher time per chapter and task completion by blind students.
