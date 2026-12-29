"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { t, type Key } from "@/i18n";
import { languageName } from "@/lib/languages";
import { CHAPTER_LANGUAGES, ownName } from "@/lib/translations";
import { Dictate, DictateNote, ErrorAlert } from "@/components/common";
import { ActionBar } from "@/components/flow/Frame";
import { Art, coverVars, groupOf, SETS, Swatch, type Cover } from "@/components/flow/Cover";
import { Icon, type IconName } from "@/components/icons";
import { usePendingLesson } from "@/components/PendingLesson";
import { SourceList } from "@/components/SourceList";
import { ApiProblem } from "@/lib/web/api";
import type { ProblemBody, SourceView } from "@/lib/types";

const MAX_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 50);

/** multipart upload with progress events (fetch has no upload progress). */
function upload(url: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("X-Studio-Client", "web"); // the session cookie goes with it (same origin)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let body: ProblemBody;
      try { body = JSON.parse(xhr.responseText); } catch { body = { type: "about:blank", title: "Upload failed", status: xhr.status }; }
      reject(new ApiProblem(body));
    };
    xhr.onerror = () => reject(new ApiProblem({ type: "about:blank", title: "Network error", status: 0, detail: "The upload did not reach the studio. Check your connection and try again." }));
    const form = new FormData();
    form.append("file", file, file.name);
    xhr.send(form);
  });
}

/** A language's own first letters, large on its tile. */
const GLYPH: Record<string, string> = { en: "En", hi: "हि", te: "తె", kn: "ಕ" };
const GETS: [IconName, Key][] = [
  ["classes", "tileText"], ["nodes", "tileMindmap"], ["bolt", "tileFlashcards"], ["help", "tileQuiz"],
  ["file", "tileSummary"], ["glossary", "tileGlossary"], ["headphones", "tileLesson"], ["chat", "tileQa"],
];
const size = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** The first step: the chapter's file, its other languages and, once there is a file, its cover. */
export function SourcesStep({ basePath, count, canAdd, canGenerate, regenerate, restarted, language, sources, onView, onChanged, onGenerate, cover, subject, title, number, back, next }: {
  basePath: string; count: number; canAdd: boolean; canGenerate: boolean; regenerate: boolean; language: string;
  /** The chapter had a draft and was restarted: offer drafting from the file it already has, before the upload fields. */
  restarted: boolean;
  /** The uploaded files (newest last) and a way to open one in the viewer. */
  sources: SourceView[]; onView: (s: SourceView) => void;
  onChanged: () => void; onGenerate: (confirm: boolean, languages: string[]) => Promise<void>;
  cover: Cover | null; subject: string; title: string; number?: number;
  back: ReactNode;
  /** Shown instead of drafting once the chapter has a draft. */
  next?: ReactNode;
}) {
  const offered = language === "en" ? [] : CHAPTER_LANGUAGES.filter((c) => c !== language);
  const [languages, setLanguages] = useState<string[]>([]);
  const tick = (code: string, on: boolean) => setLanguages((all) => (on ? [...all, code] : all.filter((c) => c !== code)));
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [note, setNote] = useState("");
  const [paste, setPaste] = useState("");
  const [way, setWay] = useState<"pdf" | "paste">("pdf");
  const [confirming, setConfirming] = useState(false);
  const [chosen, setChosen] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { pending, discard } = usePendingLesson();
  const latest = [...sources].reverse().find((x) => x.filename) ?? null;
  const set = SETS[groupOf(subject)];
  const choosing = canGenerate || regenerate;

  async function send(file: File) {
    setError(null);
    setNote("");
    if (file.size > MAX_MB * 1024 * 1024) return setError(new ApiProblem({ type: "about:blank", title: "Too large", status: 413, detail: t("tooBig", { mb: MAX_MB }) }));
    try {
      setPct(0);
      await upload(`${basePath}/sources`, file, setPct);
      if (file === pending?.file) discard();
      setNote(t("sourceAdded"));
      if (input.current) input.current.value = "";
      setChosen(null);
      setPaste("");
      onChanged();
    } catch (e) { setError(e); } finally { setPct(null); }
  }

  return (
    <>
      <div className="fl-flow fl-split sources-step">
        <section className="fl-card">
          <div className="fl-card-head">
            <div>
              <h2>{t("flAddTitle")}</h2>
              <p className="muted">{t("flAddHelp")}</p>
            </div>
            {canAdd && (
              <div className="seg" role="group" aria-label={t("flAddTitle")}>
                <button type="button" aria-pressed={way === "pdf"} onClick={() => setWay("pdf")}>{t("flTabPdf")}</button>
                <button type="button" aria-pressed={way === "paste"} onClick={() => setWay("paste")}>{t("flTabPaste")}</button>
              </div>
            )}
          </div>
          <ErrorAlert error={error} />
          {restarted && <p className="notice" role="note">{t("restartedHelp")}</p>}
          {latest && (
            <div className="fl-file" role="group" aria-label={t("uploadedFile")}>
              <span className="fl-ok" aria-hidden="true"><Icon name="tick" size={18} /></span>
              <span>
                <strong>{latest.filename}</strong>
                <small>{[latest.pages ? (latest.pages === 1 ? t("pageOne") : t("pagesN", { n: latest.pages })) : "", latest.bytes ? size(latest.bytes) : ""].filter(Boolean).join(" • ")}</small>
              </span>
              {latest.kind && latest.kind !== "txt" && <button type="button" className="fl-soft" onClick={() => onView(latest)}><Icon name="eye" size={18} />{t("viewPdf")}<span className="sr-only"> {latest.filename}</span></button>}
            </div>
          )}
          {sources.length > 1 && <SourceList sources={sources} onView={onView} />}
          {canAdd && (
            <>
              {pending?.file && (
                <div className="notice pending-lesson">
                  <span>{t("pendingFile", { name: pending.file.name })}</span>
                  <button type="button" className="primary small" disabled={pct !== null} onClick={() => void send(pending.file!)}>{t("pendingUpload")}</button>
                  <button type="button" className="small" onClick={discard}>{t("pendingDiscard")}</button>
                </div>
              )}
              {way === "pdf" ? (
                <div className={`dropzone fl-drop${over ? " over" : ""}${latest ? " slim" : ""}`}
                  onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                  onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) { setChosen(f); setNote(""); } }}>
                  <span className="fl-drop-art" aria-hidden="true"><Art name="book" /><i><Icon name="upload" size={20} /></i></span>
                  <p className="drop-title">{over ? t("dropActive") : t("dropTitle")}</p>
                  <p id="limit" className="hint">{t("dropHint", { mb: MAX_MB })}</p>
                  {chosen && <p className="drop-chosen" role="status">{t("dropChosen", { name: chosen.name })}</p>}
                  <input id="file" ref={input} type="file" hidden accept="application/pdf,.pdf,text/plain" aria-describedby="limit"
                    onChange={(e) => { setChosen(e.target.files?.[0] ?? null); setNote(""); }} />
                  <div className="row drop-actions">
                    <button type="button" onClick={() => input.current?.click()}><Icon name="pdf" size={18} />{t("uploadFile")}</button>
                    <button type="button" className="primary" disabled={pct !== null || !chosen} onClick={() => { if (chosen) void send(chosen); }}><Icon name="upload" size={18} />{pct !== null ? t("uploading") : t("uploadButton")}</button>
                  </div>
                </div>
              ) : (
                <div className="field paste-box">
                  <label htmlFor="paste">{t("pasteLabel")}</label>
                  <div className="paste-frame">
                    <textarea id="paste" value={paste} onChange={(e) => setPaste(e.target.value)} />
                    <div className="paste-foot">
                      <Dictate lang={language} onText={(x) => setPaste((p) => `${p} ${x}`.trim())} compact />
                      <DictateNote />
                      <button type="button" className="primary small paste-go" disabled={!paste.trim() || pct !== null} onClick={() => void send(new File([paste], "pasted.txt", { type: "text/plain" }))}>{t("pasteButton")}</button>
                    </div>
                  </div>
                </div>
              )}
              {pct !== null && (
                <div role="status"><div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("uploading")}><span style={{ width: `${pct}%` }} /></div><p>{t("uploadProgress", { pct })}</p></div>
              )}
            </>
          )}
          <p role="status" className="muted">{note || (count ? t("sourceStatus", { n: count }) : t("sourceNone"))}</p>
          {regenerate && (
            <div>
              <p className="notice" role="note">{t("regenerateWarn")}</p>
              {!confirming ? <button type="button" onClick={() => setConfirming(true)}>{t("regenerate")}</button> : <button type="button" className="danger" onClick={() => void onGenerate(true, languages).catch(setError)}>{t("regenerateConfirm")}</button>}
            </div>
          )}
        </section>

        <div className="fl-stack">
          <section className={`fl-card fl-cover-card${cover ? " picked" : ""}`} style={cover ? coverVars(cover) : undefined}>
            <h3>{t("flCoverTitle")}</h3>
            <p className="hint">{t(cover ? "flCoverPicked" : "flCoverLater", { subject })}</p>
            {cover && (
              <div className="fl-app-row">
                <Swatch cover={cover} />
                <span><small>{number ? t("flChapterN", { n: number }) : subject}</small><b>{title}</b></span>
              </div>
            )}
            <div className="fl-set" aria-hidden="true">
              {set.art.map((name, i) => {
                const [sky, sea, glow] = set.shades[0];
                const on = cover?.art === name;
                return (
                  <span key={name} className={`fl-swatch${on ? " on" : ""}`} style={on ? coverVars(cover!) : ({ "--cv-sky": sky, "--cv-sea": sea, "--cv-glow": glow } as CSSProperties)} data-n={i}>
                    <Art name={name} />
                  </span>
                );
              })}
            </div>
          </section>

          {offered.length > 0 && (
            <section className="fl-card">
              <fieldset className="lg-choose fl-langs">
                <legend>{t("lgChoose")}</legend>
                <p className="hint">{t("lgChooseHelp")}</p>
                <div>
                  <span className="fl-lang fixed"><span className="glyph" lang={language} aria-hidden="true">{GLYPH[language] ?? language}</span><b>{languageName(language)}</b><small>{t("flClassLanguage")}</small></span>
                  <span className="fl-lang fixed"><span className="glyph" lang="en" aria-hidden="true">En</span><b>English</b><small>{t("flAlwaysWritten")}</small></span>
                  {offered.map((code) => (
                    <label key={code} className="fl-lang">
                      <input type="checkbox" checked={languages.includes(code)} disabled={!choosing && count > 0} onChange={(e) => tick(code, e.target.checked)} />
                      <span className="glyph" lang={code} aria-hidden="true">{GLYPH[code] ?? code}</span>
                      <b lang={code}>{ownName(code)}</b>
                      <small>{languageName(code)}</small>
                      <i aria-hidden="true"><Icon name="tick" size={13} /></i>
                    </label>
                  ))}
                </div>
              </fieldset>
            </section>
          )}

          <section className="fl-card">
            <h3>{t("flGets")}</h3>
            <ul className="fl-gets">{GETS.map(([icon, key]) => <li key={key}><Icon name={icon} size={17} />{t(key)}</li>)}</ul>
          </section>
        </div>
      </div>

      <ActionBar back={back} next={next ?? (
        <button type="button" className="primary fl-big fl-shine" disabled={!canGenerate || count === 0 || pct !== null} onClick={() => void onGenerate(false, languages).catch(setError)}>
          <Icon name="sparkle" size={18} />{t("generate")}
        </button>
      )}>
        {next ? null : count === 0 ? t("flAddFirst") : t("flDraftTakes")}
      </ActionBar>
    </>
  );
}
