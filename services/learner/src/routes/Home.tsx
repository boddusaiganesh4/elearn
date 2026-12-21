import { useEffect, useRef, useState, type CSSProperties } from "react";
import { db, getJson, type PackRow } from "../db/db";
import { getLang, t } from "../i18n";
import { classTone, languageName, subjectIcon } from "../lib/classTheme";
import { formatBytes } from "../lib/crypto";
import type { ClassChapter, Content, Manifest } from "../lib/types";
import { Icon } from "../components/Icon";
import { buildQueue, DEFAULT_NEW_PER_DAY, liveKeys, newCandidates } from "../lib/srs";
import { chapterPath } from "../state/router";
import { loadStudySets } from "../state/reviews";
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

function ChapterCard({ chapter, pack, index }: { chapter: ClassChapter; pack?: PackRow; index: number }) {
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
      <div className="chapter-top">
        <span className="chapter-no" aria-hidden="true">{index}</span>
        <div className="chapter-head">
          <h3 lang={pack?.manifest.targetLanguage ?? app.classRow?.language}>{chapter.title}</h3>
          <div className="chips-inline">
            {pack && <span className="badge ok">✓ {t("chapter.ready")}</span>}
            {pack && !progress?.opened && <span className="badge info">{t("chapter.new")}</span>}
            {update && <span className="badge warn">{t("chapter.update_chip")}</span>}
          </div>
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
      <div className="actions">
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
          <button type="button" className={update ? "btn ghost" : "btn"} onClick={() => go(`/chapter/${chapter.chapterId}`)}>
            {t("chapter.open")}
          </button>
        )}
      </div>
      {pack && ((!pack.audioReady && audioSize > 0) || redistributable) && (
        <div className="more-menu">
          {!pack.audioReady && audioSize > 0 && (
            <button type="button" className="btn ghost" disabled={!!prog || !app.online} onClick={() => void app.downloadAudio(chapter.chapterId)}>
              {t("audio.download", { size: formatBytes(audioSize) })}
            </button>
          )}
          {redistributable && (
            <button type="button" className="link-btn" onClick={() => void doShare()}>
              {t("share.export")}
            </button>
          )}
        </div>
      )}
      {pack && !redistributable && <p className="muted small">{t("share.blocked")}</p>}
      {!app.online && !pack && <p className="muted small">{t("install.need_online")}</p>}
      {msg && <p role="status" className="muted small">{msg}</p>}
    </li>
  );
}

interface TodayItem {
  key: string;
  icon: string;
  title: string;
  detail?: string;
  detailLang?: string;
  action: string;
  to: string;
}

/** The "Today" card (plan 4.2): one place that says what to do next, built only from data on this device. */
function Today() {
  const app = useApp();
  const progress = useLive(() => db.progress.toArray(), [], []);
  const unseen = useLive(() => db.replies.filter((r) => !r.seen).count(), [], 0);
  const reviewed = useLive(async () => { const r = await db.reviews.orderBy("due").toArray(); return `${r.length}:${Math.max(0, ...r.map((x) => x.reviewedAt))}`; }, [], "");
  const [items, setItems] = useState<TodayItem[] | null>(null);
  const newPerDay = app.profile.prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY;
  const key = `${app.packs.map((p) => `${p.chapterId}@${p.version}`).join()}|${progress.map((p) => `${p.chapterId}:${p.lastParagraph}:${p.lastOpenedAt}`).join()}|${unseen}|${reviewed}|${newPerDay}`;

  useEffect(() => {
    let live = true;
    void (async () => {
      const out: TodayItem[] = [];
      const byRecent = [...progress].filter((p) => p.lastOpenedAt && app.packs.some((k) => k.chapterId === p.chapterId)).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""));
      const last = byRecent[0];
      const lastPack = last && app.packs.find((p) => p.chapterId === last.chapterId);
      if (last && lastPack) {
        const content = await getJson<Content>(lastPack.chapterId, lastPack.version, "content.json");
        const para = content?.paragraphs.find((p) => p.id === last.lastParagraph) ?? content?.paragraphs[0];
        const excerpt = para?.sentences.map((s) => s.standard).join(" ").replace(/\[\[[^\]|]*\|?([^\]]*)\]\]/g, "$1");
        out.push({
          key: "continue", icon: "chapter", title: t("today.continue", { title: lastPack.manifest.title }),
          detail: excerpt ? `“${excerpt.slice(0, 90)}${excerpt.length > 90 ? "…" : ""}”` : undefined, detailLang: lastPack.manifest.targetLanguage,
          action: t("home.continue_btn"), to: chapterPath(lastPack.chapterId, "read", { p: para?.id }),
        });
      }
      // One review item for everything FSRS says is due today, plus today's new items (plan 6.1).
      const sets = await loadStudySets(app.packs);
      const rows = await db.reviews.toArray();
      const now = Date.now();
      const queue = buildQueue(rows, sets.flatMap((x) => newCandidates(x.pack.chapterId, x.study)), liveKeys(new Map(sets.map((x) => [x.pack.chapterId, x.live]))), now, newPerDay);
      if (queue.length) {
        const fresh = queue.filter((q) => !rows.some((r) => r.chapterId === q.chapterId && r.itemId === q.itemId)).length;
        out.push({
          key: "review", icon: "flashcards", title: t("today.review", { n: queue.length }),
          detail: t("today.review_detail", { due: queue.length - fresh, fresh, min: Math.max(1, Math.round((queue.length * 20) / 60)) }),
          action: t("today.start"), to: "/review",
        });
      }
      if (unseen && last && lastPack) out.push({ key: "replies", icon: "ask", title: t("today.replies", { n: unseen }), action: t("today.read"), to: chapterPath(lastPack.chapterId, "ask") });
      if (live) setItems(out.slice(0, 5));
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!items || !app.packs.length) return null;
  return (
    <section className="card today" aria-labelledby="today-h">
      <div className="today-head">
        <span className="tile-icon" aria-hidden="true"><Icon name="today" /></span>
        <h2 id="today-h">{t("today.title")}</h2>
      </div>
      {items.length === 0 ? (
        <p className="muted">{t("today.clear")}</p>
      ) : (
        <ul className="today-list">
          {items.map((it) => (
            <li key={it.key} className="today-item">
              <span className="today-icon" aria-hidden="true"><Icon name={it.icon} size={18} /></span>
              <span className="today-text">
                <span className="today-title">{it.title}</span>
                {it.detail && <span className="today-detail muted small" lang={it.detailLang}>{it.detail}</span>}
              </span>
              <button type="button" className="btn ghost" onClick={() => go(it.to)} aria-label={`${it.action}: ${it.title}`}>
                {it.action}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Home() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const row = app.classRow;
  if (!row) return <p className="pad" role="status">{t("common.loading")}</p>;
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
        {app.classes.length > 1 && (
          <div className="class-switch">
            <label htmlFor="class-pick" className="muted small">{t("home.switch_class")}</label>
            <select id="class-pick" value={row.classCode} onChange={(e) => void app.switchClass(e.target.value)}>
              {app.classes.map((c) => <option key={c.classCode} value={c.classCode} lang={c.language}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div className="class-hero" style={{ "--tone": classTone(row.index.grade) } as CSSProperties}>
          <span className="class-icon" aria-hidden="true"><Icon name={subjectIcon(row.index.subject)} size={28} /></span>
          <div className="class-hero-text">
            <h1 lang={row.language}>{row.name}</h1>
            <ul className="meta-chips">
              <li>{row.index.subject}</li>
              <li>{t("home.grade", { n: row.index.grade })}</li>
              <li lang={row.language}>{languageName(row.language, getLang())}</li>
              {row.index.teacherName && <li>{row.index.teacherName}</li>}
              <li>{t("home.code")} {row.classCode}</li>
            </ul>
          </div>
        </div>
      </header>
      <Today />
      <h2 className="section">{t("home.chapters")}</h2>
      {row.index.chapters.length === 0 && <p className="muted">{t("home.no_chapters")}</p>}
      <ul className="cards">
        {row.index.chapters.map((c, i) => (
          <ChapterCard key={c.chapterId} index={i + 1} chapter={c} pack={app.packs.find((p) => p.chapterId === c.chapterId && (p.imported || p.classCode === row.classCode))} />
        ))}
      </ul>
      {imported.length > 0 && (
        <section aria-labelledby="imp-h">
          <h2 id="imp-h" className="section">{t("home.imported")}</h2>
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
