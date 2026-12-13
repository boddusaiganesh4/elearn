import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { DemoButton } from "@/components/site/DemoButton";
import { HeroGenerator } from "@/components/site/HeroGenerator";
import { WorkspaceArt } from "@/components/site/WorkspaceArt";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: `${BRAND.name} AI — ${BRAND.tagline}` };

const CARDS: [string, string, string, string][] = [
  ["AI Lesson Planner", "Upload a chapter and get a complete draft lesson pack to review.", "/features#drafting", "M6 2h8l5 5v15H6zM14 2v5h5M9 13h7M9 17h4"],
  ["Mind Maps", "Visual study maps drafted from each chapter, editable by the teacher.", "/features#mind-maps", "M8.500 10.500 15.500 6.500m-7 7 7 4M6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm12-7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"],
  ["Audio Recaps", "Read-aloud audio for every sentence, saved on the phone.", "/features#audio", "M3 10v4M7.500 6v12M12 3v18M16.500 7v10M21 10v4"],
  ["Flashcards & Quizzes", "Spaced review cards and quizzes with hints and feedback.", "/features#practice", "M6 2h8l5 5v15H6zM14 2v5h5M9 13l2 2 4-4M9 18h7"],
  ["Offline Study App", "Students learn on low-cost phones, even without internet.", "/solutions#students", "M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Zm4 17h2"],
  ["AI Study Tutor", "Answers only from the chapter, and passes questions to you.", "/features#tutor", "M12 3a9 8 0 1 1-4 15.200L3 20l1.500-4.200A8 8 0 0 1 12 3ZM8 11h.1m3.900 0h.1m3.900 0h.1"],
];

export default async function Welcome() {
  const signedIn = (await cookies()).has(SESSION_COOKIE);
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="hero-pill"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10Z" /></svg>Introducing eLearn AI — the all-in-one educator platform</p>
            <h1 id="hero-title">Transform any textbook into <span className="grad">interactive lessons <span className="swoosh">in minutes</span></span></h1>
            <p className="hero-sub">Upload a textbook chapter as a PDF or paste its text. eLearn AI drafts it in your students&apos; language with mind maps, flashcards, read-aloud audio and quizzes, and you check it before they see it.</p>
            <HeroGenerator signedIn={signedIn} />
            <div className="hero-actions">
              <Link className="btn-primary" href={signedIn ? "/" : "/register"}>Create Free Lesson Pack <span aria-hidden="true">→</span></Link>
              <DemoButton />
            </div>
            <ul className="proof">
              <li><span className="star" aria-hidden="true">★</span>Free to use</li>
              <li>Nothing reaches students until a teacher approves it</li>
              <li>Works offline</li>
            </ul>
            <ul className="proof soft" aria-label="Languages a class can learn in, among others">
              {["हिन्दी", "తెలుగు", "தமிழ்", "ಕನ್ನಡ", "मराठी", "বাংলা"].map((l) => <li key={l}>{l}</li>)}
            </ul>
          </div>
          <div className="hero-picture">
            <p className="sr-only">Picture of a lesson workspace: a mind map of photosynthesis, a practice quiz, audio read-along, an AI tutor and teacher review.</p>
            <WorkspaceArt />
          </div>
        </div>
      </section>
      <section className="strip" aria-label="What you get">
        <ul>
          {CARDS.map(([title, text, href, path]) => (
            <li key={title}>
              <Link href={href}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
                <h2>{title}</h2>
                <p>{text}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
