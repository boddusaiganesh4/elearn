"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { ApiProblem, messageOf } from "@/lib/web/api";
import type { ChapterStatus } from "@/lib/types";

export function ErrorAlert({ error }: { error: unknown }) {
  if (!error) return null;
  const retry = error instanceof ApiProblem && error.problem.retryAfterSeconds ? ` Try again in ${error.problem.retryAfterSeconds} seconds.` : "";
  return (
    <div className="alert" role="alert">
      <strong>{t("errorTitle")}.</strong> {messageOf(error)}{retry}
    </div>
  );
}

const STATUS_TEXT: Record<ChapterStatus, [string, string]> = {
  created: ["Created", ""],
  sources_added: ["Source added", ""],
  drafting: ["Drafting", "warn"],
  draft_ready: ["Draft ready", "sel"],
  in_review: ["In review", "sel"],
  approved: ["Approved", "ok"],
  building: ["Building", "warn"],
  built: ["Built", "ok"],
  published: ["Published", "ok"],
  failed: ["Failed", "bad"],
};

export const statusLabel = (status: ChapterStatus) => STATUS_TEXT[status][0];

/** Status is always text, never colour alone. */
export function StatusChip({ status }: { status: ChapterStatus }) {
  const [label, tone] = STATUS_TEXT[status];
  return <span className={`chip ${tone}`}>{label}</span>;
}

export function Loading() {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLong(true), 1000);
    return () => clearTimeout(id);
  }, []);
  return (
    <div role="status">
      <p>{long ? t("loadingLong") : t("loading")}</p>
      <div className="skeleton" /><div className="skeleton" style={{ width: "70%" }} />
    </div>
  );
}

type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> & { length: number } }) => void) | null; onend: (() => void) | null; start(): void; stop(): void };
type RecognitionCtor = new () => Recognition;

function useDictationSupported() {
  return useSyncExternalStore(
    () => () => {},
    () => {
      const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
      return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition);
    },
    () => false,
  );
}

/** The privacy notice for compact Dictate buttons, shown once above a list of them. */
export function DictateNote() {
  return useDictationSupported() ? <p id="dictate-note" className="hint">{t("dictateNote")}</p> : null;
}

/** Dictate button using the browser's SpeechRecognition; hidden where unsupported. Typing always works. */
export function Dictate({ onText, lang, compact = false }: { onText: (text: string) => void; lang: string; compact?: boolean }) {
  const supported = useDictationSupported();
  const [on, setOn] = useState(false);
  const rec = useRef<Recognition | null>(null);
  if (!supported) return null;
  const toggle = () => {
    if (on) return rec.current?.stop();
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition)!;
    const r = new Ctor();
    r.lang = lang;
    r.continuous = false;
    r.interimResults = false;
    r.onresult = (e) => onText(Array.from({ length: e.results.length }, (_, i) => e.results[i][0].transcript).join(" "));
    r.onend = () => setOn(false);
    rec.current = r;
    setOn(true);
    r.start();
  };
  return (
    <span>
      <button type="button" className="small" aria-pressed={on} aria-describedby={compact ? "dictate-note" : undefined} onClick={toggle}>{on ? t("dictateStop") : t("dictate")}</button>
      {!compact && <span className="hint"> {t("dictateNote")}</span>}
    </span>
  );
}

export function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <small className="muted">{hint}</small>}
      {error && <div className="field-error" id={`${id}-err`}>{error}</div>}
    </div>
  );
}

export const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "later");
/** Date and time, for things that last days (the activity log, account dates). */
export const fmtWhen = (iso?: string) => (iso ? new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
