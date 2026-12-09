import { useEffect, useRef, useState } from "react";
import { db, getJson, type PackRow } from "../db/db";
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import type { ClassChapter, Flashcard, Manifest, Study } from "../lib/types";
import { useApp } from "../state/app";
import { go, useLive } from "../state/hooks";
import { audioBytesFromManifest, exportPack, fetchManifest, importPack, InstallError, isAudioClip } from "../sync/install";

function coreBytes(m: Manifest): number {
  return m.files.filter((f) => f.role === "client" && !isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0);
}

async function shareFile(chapterId: string, version: number): Promise<"shared" | "downloaded"> {
  const bytes = await exportPack(chapterId);
  const file = new File([bytes.slice().buffer as ArrayBuffer], `${chapterId}-v${version}.zip`, { type: "application/zip" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: chapterId });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "shared";
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "downloaded";
}

function ChapterCard({ chapter, pack }: { chapter: ClassChapter; pack?: PackRow }) {
  const app = useApp();
  const [sizes, setSizes] = useState<{ core: number; audio: number } | null>(null);
  const progress = useLive(() => db.progress.get(chapter.chapterId), [chapter.chapterId], undefined);
  const prog = app.progress[chapter.chapterId];
  const update = app.updates[chapter.chapterId];
  const installing = app.installing.find((p) => p.chapterId === chapter.chapterId);
  const error = app.errors[chapter.chapterId];

  useEffect(() => {
    if (pack || !app.online) return;
    let live = true;
    fetchManifest(chapter)
      .then((m) => live && setSizes({ core: coreBytes(m), audio: audioBytesFromManifest(m) }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [pack, chapter, app.online]);

  const audioSize = pack ? pack.manifest.files.filter((f) => isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0) : 0;
  const redistributable = pack?.manifest.license.redistributable ?? true;
  const [msg, setMsg] = useState("");

  const doShare = async () => {
    try {
      const r = await shareFile(chapter.chapterId, pack?.version ?? chapter.version);
      setMsg(r === "shared" ? t("share.shared") : t("share.downloaded"));
    } catch {
      setMsg(t("share.failed"));
    }
  };

  return (
    <li className="card chapter-card">
      <div className="row between">
        <h3 lang={pack?.manifest.targetLanguage ?? app.classRow?.language}>{chapter.title}</h3>
        <div className="chips-inline">
          {pack && <span className="badge ok">✓ {t("chapter.ready")}</span>}
          {pack && !progress?.opened && <span className="badge info">{t("chapter.new")}</span>}
          {update && <span className="badge warn">{t("chapter.update_chip")}</span>}
        </div>
      </div>
      <p className="muted small">
        {t("chapter.version", { v: pack?.version ?? chapter.version })} ·{" "}
        {pack ? t("chapter.size_installed", { size: formatBytes(pack.manifest.files.filter((f) => f.role === "client" && (pack.audioReady || !isAudioClip(f.path))).reduce((n, f) => n + f.bytes, 0)) }) : sizes ? t("chapter.size_core", { size: formatBytes(sizes.core), audio: formatBytes(sizes.audio) }) : t("chapter.size_all", { size: formatBytes(chapter.clientBytes) })}
      </p>
      {update && (
        <p className="notice-text" role="status">
          {t("chapter.update_text", { size: formatBytes(update.bytes) })}
          {update.changelog ? ` ${t("chapter.changelog")}: ${update.changelog}` : ""}
        </p>
      )}
      {prog && prog !== "audio" && (
        <progress value={prog.bytesDone} max={Math.max(1, prog.bytesTotal)} aria-label={t("install.progress")} />
      )}
      {prog === "audio" && <p role="status" className="muted">{t("audio.installing")}</p>}
      {installing && !prog && <p className="muted small">{t("install.resume_note")}</p>}
      {error && (
        <p role="alert" className="error-text">
          {error} {error === t("install.quota") && <button type="button" className="link-btn" onClick={() => go("/settings")}>{t("install.free_space")}</button>}
        </p>
      )}
      <div className="row">
        {!pack && (
          <button type="button" className="btn" disabled={!!prog || !app.online} onClick={() => void app.install(chapter)}>
            {installing ? t("install.resume") : t("install.download")}
          </button>
        )}
        {pack && update && (
          <button type="button" className="btn" disabled={!!prog || !app.online} onClick={() => void app.install(chapter)}>
            {t("install.update")}
          </button>
        )}
        {pack && (
          <button type="button" className="btn" onClick={() => go(`/chapter/${chapter.chapterId}`)}>
            {t("chapter.open")}
          </button>
        )}
        {pack && !pack.audioReady && audioSize > 0 && (
          <button type="button" className="btn ghost" disabled={!!prog || !app.online} onClick={() => void app.downloadAudio(chapter.chapterId)}>
            {t("audio.download", { size: formatBytes(audioSize) })}
          </button>
        )}
        {pack && redistributable && (
          <button type="button" className="btn ghost" onClick={() => void doShare()}>
            {t("share.export")}
          </button>
        )}
      </div>
      {pack && !redistributable && <p className="muted small">{t("share.blocked")}</p>}
      {!app.online && !pack && <p className="muted small">{t("install.need_online")}</p>}
      {msg && <p role="status" className="muted small">{msg}</p>}
    </li>
  );
}

function Recap() {
  const app = useApp();
  const [cards, setCards] = useState<{ card: Flashcard; lang: string }[]>([]);
  const key = app.packs.map((p) => `${p.chapterId}@${p.version}`).join();
  useEffect(() => {
    let live = true;
    void (async () => {
      const out: { card: Flashcard; lang: string }[] = [];
      for (const pack of app.packs) {
        const prog = await db.progress.get(pack.chapterId);
        const again = Object.entries(prog?.flashRatings ?? {}).filter(([, r]) => r === "again").map(([id]) => id);
        if (!again.length) continue;
        const study = await getJson<Study>(pack.chapterId, pack.version, "study.json");
        for (const c of study?.flashcards ?? []) if (again.includes(c.id)) out.push({ card: c, lang: pack.manifest.targetLanguage });
      }
      if (live) setCards(out.slice(0, 3));
    })();
    return () => {
      live = false;
    };
  }, [key]);
  if (!cards.length) return null;
  return (
    <section className="card" aria-labelledby="recap-h">
      <h2 id="recap-h">{t("home.recap")}</h2>
      <ul>
        {cards.map(({ card, lang }) => (
          <li key={card.id} lang={lang}>
            <details>
              <summary>{card.front}</summary>
              {card.back}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Home() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const progress = useLive(() => db.progress.toArray(), [], []);
  const row = app.classRow;
  if (!row) return <p className="pad" role="status">{t("common.loading")}</p>;
  const last = [...progress].filter((p) => p.lastOpenedAt && app.packs.some((k) => k.chapterId === p.chapterId)).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""))[0];
  const lastPack = last && app.packs.find((p) => p.chapterId === last.chapterId);
  const imported = app.packs.filter((p) => p.imported);

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const pack = await importPack(new Uint8Array(await file.arrayBuffer()));
      setMsg(t("import.done", { title: pack.manifest.title }));
    } catch (e) {
      setMsg(e instanceof InstallError && e.code === "already" ? t("import.already") : t("import.failed"));
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="home pad">
      <header className="class-head">
        <h1 lang={row.language}>{row.name}</h1>
        <p className="muted">
          {row.index.subject} · {t("home.grade", { n: row.index.grade })}
          {row.index.teacherName ? ` · ${row.index.teacherName}` : ""} · <span>{t("home.code")} {row.classCode}</span>
        </p>
      </header>
      {lastPack && (
        <section className="card continue" aria-labelledby="cont-h">
          <h2 id="cont-h">{t("home.continue")}</h2>
          <p lang={lastPack.manifest.targetLanguage}>{lastPack.manifest.title}</p>
          {last?.lastParagraph && <p className="muted small">{t("home.continue_at", { id: last.lastParagraph })}</p>}
          <button type="button" className="btn" onClick={() => go(`/chapter/${lastPack.chapterId}`)}>
            {t("home.continue_btn")}
          </button>
        </section>
      )}
      <Recap />
      <h2>{t("home.chapters")}</h2>
      {row.index.chapters.length === 0 && <p className="muted">{t("home.no_chapters")}</p>}
      <ul className="cards">
        {row.index.chapters.map((c) => (
          <ChapterCard key={c.chapterId} chapter={c} pack={app.packs.find((p) => p.chapterId === c.chapterId)} />
        ))}
      </ul>
      {imported.length > 0 && (
        <section aria-labelledby="imp-h">
          <h2 id="imp-h">{t("home.imported")}</h2>
          <ul className="cards">
            {imported.map((p) => (
              <li key={p.chapterId} className="card">
                <h3>{p.manifest.title}</h3>
                <button type="button" className="btn" onClick={() => go(`/chapter/${p.chapterId}`)}>{t("chapter.open")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="card">
        <h2>{t("import.title")}</h2>
        <p className="muted small">{t("import.help")}</p>
        <input ref={fileRef} id="import-file" type="file" accept=".zip,application/zip" className="sr-only" aria-label={t("import.button")} tabIndex={-1} onChange={(e) => void onFile(e.target.files?.[0])} />
        <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
          {t("import.button")}
        </button>
        {msg && <p role="status">{msg}</p>}
      </div>
    </div>
  );
}
