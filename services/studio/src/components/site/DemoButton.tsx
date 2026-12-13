"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui";

const STEPS: [string, string, string][] = [
  ["📄", "Upload a chapter", "A teacher uploads a textbook chapter as a PDF, or pastes its text. It stays with your school's studio."],
  ["✨", "AI drafts the lesson", "eLearn AI reads it page by page, writes it at three reading levels in the class language, and drafts a mind map, flashcards, a quiz and key terms."],
  ["✅", "The teacher checks it", "Numbers, terms and anything the AI was unsure about come first. Nothing reaches students until a teacher approves it."],
  ["📦", "Publish to the class", "The approved chapter becomes a small pack. Students join with their account or the class card."],
  ["📱", "Students study offline", "On a basic phone: read, listen, explore the map, practise, and ask the tutor. Progress syncs when there is internet."],
];
const STEP_MS = 6000;

/** "Watch the demo": a five-step walk through the product that moves on by itself unless paused or reduced motion is set. */
export function DemoButton() {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!open || !playing) return;
    const timer = setTimeout(() => (at === STEPS.length - 1 ? setPlaying(false) : setAt(at + 1)), STEP_MS);
    return () => clearTimeout(timer);
  }, [open, playing, at]);

  function start() {
    setAt(0);
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setOpen(true);
  }
  const step = (n: number) => { setPlaying(false); setAt(n); };
  const [icon, title, text] = STEPS[at];

  return (
    <>
      <button type="button" className="btn-demo" aria-haspopup="dialog" onClick={start}>
        Watch the Demo <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8Z" /></svg>
      </button>
      {open && (
        <Modal open size="md" title="How eLearn AI works" onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" onClick={() => step(at - 1)} disabled={at === 0}>Back</button>
              <button type="button" onClick={() => setPlaying(!playing)} disabled={at === STEPS.length - 1}>{playing ? "Pause" : "Play"}</button>
              {at === STEPS.length - 1
                ? <Link className="btn primary" href="/register">Create your account</Link>
                : <button type="button" className="primary" onClick={() => step(at + 1)}>Next</button>}
            </>
          }>
          <div className="demo-step" aria-live="polite">
            <span className="demo-icon" aria-hidden="true">{icon}</span>
            <p className="demo-count">Step {at + 1} of {STEPS.length}</p>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
          <div className="demo-bar" aria-hidden="true">{STEPS.map((s, i) => <span key={s[1]} className={i <= at ? "on" : ""} />)}</div>
        </Modal>
      )}
    </>
  );
}
