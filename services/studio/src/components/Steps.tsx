"use client";

import { useRef, useState } from "react";
import { t, type Key } from "@/i18n";
import { languageName } from "@/lib/languages";
import { CHAPTER_LANGUAGES, ownName } from "@/lib/translations";
import { Dictate, DictateNote, ErrorAlert, fmtTime } from "@/components/common";
import { Icon } from "@/components/icons";
import { usePendingLesson } from "@/components/PendingLesson";
import { ApiProblem } from "@/lib/web/api";
import type { JobView, ProblemBody, SourceView } from "@/lib/types";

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

export function SourcesStep({ basePath, count, canAdd, canGenerate, regenerate, restarted, language, sources, onView, onChanged, onGenerate }: {
  basePath: string; count: number; canAdd: boolean; canGenerate: boolean; regenerate: boolean; language: string;
  /** The chapter had a draft and was restarted: offer drafting from the file it already has, before the upload fields. */
  restarted: boolean;
  /** The uploaded files (newest last) and a way to open one in the viewer. */
  sources: SourceView[]; onView: (s: SourceView) => void;
  onChanged: () => void; onGenerate: (confirm: boolean, languages: string[]) => Promise<void>;
}) {
  const offered = language === "en" ? [] : CHAPTER_LANGUAGES.filter((c) => c !== language);
  const [languages, setLanguages] = useState<string[]>([]);
  const tick = (code: string, on: boolean) => setLanguages((all) => (on ? [...all, code] : all.filter((c) => c !== code)));
  const picker = offered.length > 0 && (canGenerate || regenerate) && (
    <fieldset className="lg-choose">
      <legend>{t("lgChoose")}</legend>
      {offered.map((code) => (
        <label key={code}><input type="checkbox" checked={languages.includes(code)} onChange={(e) => tick(code, e.target.checked)} /> <span lang={code}>{ownName(code)}</span> · {languageName(code)}</label>
      ))}
      <p className="hint">{t("lgChooseHelp")}</p>
    </fieldset>
  );
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [note, setNote] = useState("");
  const [paste, setPaste] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [chosen, setChosen] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { pending, discard } = usePendingLesson();
  const latest = [...sources].reverse().find((x) => x.filename) ?? null;

  const generate = canGenerate && count > 0 && !regenerate
    ? <button className="primary" onClick={() => void onGenerate(false, languages).catch(setError)}><Icon name="sparkle" size={18} />{t("generate")}</button>
    : null;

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
    <div className="stack sources-step">
      <h2>{t("sourcesTitle")}</h2>
      <p className="muted">{t("sourcesHelp")}</p>
      <ErrorAlert error={error} />
      {picker}
      {generate && (
        <div className="generate-banner">
          <Icon name="sparkle" size={22} />
          <p>{restarted ? t("restartedHelp") : t("generateBannerNew")}</p>
          {generate}
        </div>
      )}
      {latest && (
        <div className="file-card" role="group" aria-label={t("uploadedFile")}>
          <Icon name={latest.kind === "pdf" ? "pdf" : "file"} size={26} className={latest.kind === "pdf" ? "is-pdf" : undefined} />
          <span>
            <strong>{latest.filename}</strong>
            <small>{[latest.pages ? (latest.pages === 1 ? t("pageOne") : t("pagesN", { n: latest.pages })) : "", latest.bytes ? (latest.bytes >= 1_000_000 ? `${(latest.bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(latest.bytes / 1024))} KB`) : ""].filter(Boolean).join(" • ")}</small>
          </span>
          {latest.kind && latest.kind !== "txt" && <button type="button" onClick={() => onView(latest)}><Icon name="eye" size={18} />{t("viewPdf")}<span className="sr-only"> {latest.filename}</span></button>}
        </div>
      )}
      {canAdd && (
        <>
          {pending?.file && (
            <div className="notice pending-lesson">
              <span>{t("pendingFile", { name: pending.file.name })}</span>
              <button type="button" className="primary small" disabled={pct !== null} onClick={() => void send(pending.file!)}>{t("pendingUpload")}</button>
              <button type="button" className="small" onClick={discard}>{t("pendingDiscard")}</button>
            </div>
          )}
          <div className={over ? "dropzone over" : "dropzone"}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) { setChosen(f); setNote(""); } }}>
            <Icon name="upload" size={40} />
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
          {pct !== null && (
            <div role="status"><div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("uploading")}><span style={{ width: `${pct}%` }} /></div><p>{t("uploadProgress", { pct })}</p></div>
          )}
          <div className="or-divider" aria-hidden="true"><span>{t("orDivider")}</span></div>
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
        </>
      )}
      <p role="status">{note || (count ? t("sourceStatus", { n: count }) : t("sourceNone"))}</p>
      {regenerate && (
        <div>
          <p className="notice" role="note">{t("regenerateWarn")}</p>
          {!confirming ? <button onClick={() => setConfirming(true)}>{t("regenerate")}</button> : <button className="danger" onClick={() => void onGenerate(true, languages).catch(setError)}>{t("regenerateConfirm")}</button>}
        </div>
      )}
    </div>
  );
}

export function JobProgress({ job, title, help }: { job?: JobView; title: string; help: string }) {
  const pct = job?.percent ?? 0;
  const stage = job?.stage ? t(`stage_${job.stage}` as Key) : "";
  return (
    <div className="stack" role="status" aria-live="polite">
      <h2>{title}</h2>
      <p className="muted">{help}</p>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={title}><span style={{ width: `${pct}%` }} /></div>
      <p>{stage} {job?.status === "queued" ? "(waiting to start)" : `· ${pct}%`}</p>
      {job?.status === "paused_quota" && <p className="notice">{t("pausedQuota", { time: fmtTime(job.resumesAt) })}</p>}
    </div>
  );
}
