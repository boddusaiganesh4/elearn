"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { LANGUAGES } from "@/lib/languages";
import { savePending } from "@/lib/web/pendingLesson";

const COURSES: [string, number, string][] = [6, 7, 8, 9, 10, 11, 12].flatMap((g) => ["Science", "Mathematics", "Social Science"].map((s) => [`Grade ${g} • ${s}`, g, s] as [string, number, string]));
const MAX_BYTES = 50 * 1024 * 1024;

const TRY: [string, string, string][] = [
  ["Interactive Flashcards", "/features#practice", "bolt"],
  ["Audio Recaps", "/features#audio", "headphones"],
  ["Quizzes", "/features#practice", "game"],
  ["Mind Maps", "/features#mind-maps", "clipboard"],
];

const GLYPHS: Record<string, string> = {
  bolt: "M13 2 4 14h7l-1 8 9-12h-7l1-8Z",
  headphones: "M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H5a1 1 0 0 1-1-1v-5Zm16 0h-3v6h2a1 1 0 0 0 1-1v-5Z",
  game: "M7 7h10a5 5 0 0 1 5 5l-.6 4.400a2.400 2.400 0 0 1-4.200 1.100L15 15H9l-2.200 2.500a2.400 2.400 0 0 1-4.200-1.100L2 12a5 5 0 0 1 5-5Zm1 2v4M6 11h4m6-1h.1m1.9 2h.1",
  clipboard: "M9 4h6v3H9zM9 5H6v16h12V5h-3M9 12h6M9 16h6",
};

/** "Drop a textbook or type a topic": keeps it in this browser and takes the visitor to where it can be drafted. */
export function HeroGenerator({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [course, setCourse] = useState("Grade 9 • Science");
  const [language, setLanguage] = useState("hi");
  const [file, setFile] = useState<File>();
  const [note, setNote] = useState("");
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const text = useRef<HTMLInputElement>(null);

  function take(f?: File) {
    if (!f) return;
    if (!/\.(pdf|txt)$/i.test(f.name)) return setNote("Choose a PDF or a plain text (.txt) file.");
    if (f.size > MAX_BYTES) return setNote("That file is larger than 50 MB.");
    setFile(f);
    setNote("");
  }

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim() && !file) {
      setNote("Type a lesson topic or choose a file first.");
      text.current?.focus();
      return;
    }
    const [, grade, subject] = COURSES.find(([label]) => label === course)!;
    await savePending({ topic: topic.trim(), grade, subject, language, file });
    router.push(signedIn ? "/" : "/register");
  }

  return (
    <>
      <form className={`gen${over ? " over" : ""}`} onSubmit={(e) => void go(e)} noValidate
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
        <p className="gen-title" id="gen-label">Drop textbook PDF or paste lesson topic...</p>
        <button type="button" className="gen-upload" aria-label="Choose a PDF or text file" onClick={() => picker.current?.click()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h8l5 5v15H6zM14 2v5h5M12.500 18v-7m-3 3 3-3 3 3" /></svg>
        </button>
        <span className="gen-input">
          <input ref={text} aria-labelledby="gen-label" value={topic} maxLength={200} onChange={(e) => { setTopic(e.target.value); setNote(""); }}
            placeholder="e.g., Grade 9 Biology: Photosynthesis or Chapter 5 Mechanics" />
          <button type="button" aria-label="Attach a file" onClick={() => picker.current?.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20 11-8.500 8.500a5 5 0 0 1-7-7l9-9a3.400 3.400 0 0 1 4.800 4.800l-9 9a1.700 1.700 0 0 1-2.400-2.400L15 6" /></svg>
          </button>
        </span>
        <input ref={picker} type="file" accept="application/pdf,.pdf,text/plain,.txt" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => take(e.target.files?.[0])} />
        <button type="submit" className="gen-go">Generate with AI <span aria-hidden="true">✧</span></button>
        <div className="gen-chips">
          <select aria-label="Class and subject" value={course} onChange={(e) => setCourse(e.target.value)}>
            {COURSES.map(([label]) => <option key={label}>{label}</option>)}
          </select>
          <label>Language:
            <select value={language} onChange={(e) => setLanguage(e.target.value)}>
              {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          {file && <span className="gen-file">{file.name} <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFile(undefined)}>×</button></span>}
        </div>
        <p className="gen-note" role="status">{note}</p>
      </form>

      <div className="try">
        <span>Try:</span>
        <ul>
          {TRY.map(([label, href, glyph]) => (
            <li key={label}><Link href={href} className={`try-${glyph}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPHS[glyph]} /></svg>{label}</Link></li>
          ))}
        </ul>
      </div>
    </>
  );
}
