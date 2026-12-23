import { useEffect, useRef, useState, type CSSProperties } from "react";
import { db, getJson, type PackRow } from "../db/db";
import { getLang, t } from "../i18n";
import { classTone, languageName, subjectIcon } from "../lib/classTheme";
import { formatBytes } from "../lib/crypto";
import { percentRead } from "../lib/progress";
import { chapterSteps } from "../lib/path";
import { stepRoute, usePathState } from "../state/path";
import { saveFile } from "../lib/saveFile";
import type { ClassChapter, Content, Manifest, Mindmap, Study } from "../lib/types";
import { Icon } from "../components/Icon";
import { buildQueue, DEFAULT_NEW_PER_DAY, liveKeys, newCandidates } from "../lib/srs";
import { chapterPath } from "../state/router";
import { loadStudySets, openedChapters } from "../state/reviews";
import { useReplies } from "../state/replies";
import { useApp } from "../state/app";
import { go, useLive } from "../state/hooks";
import { audioBytesFromManifest, exportPack, fetchManifest, importPack, InstallError, isAudioClip } from "../sync/install";

function coreBytes(m: Manifest): number {
  return m.files.filter((f) => f.role === "client" && !isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0);
}

async function shareFile(chapterId: string, version: number) {
  const bytes = await exportPack(chapterId);
  return saveFile(new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/zip" }), `${chapterId}-v${version}.zip`);
}

function ChapterCard({ chapter, pack, index }: { chapter: ClassChapter; pack?: PackRow; index: number }) {
  const app = useApp();
  const [sizes, setSizes] = useState<{ core: number; audio: number } | null>(null);
  const [nativeTitle, setNativeTitle] = useState("");
  const progress = useLive(() => db.progress.get(chapter.chapterId), [chapter.chapterId], undefined);
  const path = usePathState(pack);
  const step = progress?.opened ? (path?.resume?.id ?? path?.next) : undefined;
  const learn = () => go(chapterPath(chapter.chapterId));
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

  // The chapter's own title in the class language, shown under the English one once the chapter is on the phone.
  useEffect(() => {
    if (!pack) return;
    let live = true;
    void getJson<Content>(pack.chapterId, pack.version, "content.json").then((c) => live && setNativeTitle(c?.title.target ?? ""));
    return () => {
      live = false;
    };
  }, [pack]);

  const audioSize = pack ? pack.manifest.files.filter((f) => isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0) : 0;
  const redistributable = pack?.manifest.license.redistributable ?? true;
  const [msg, setMsg] = useState("");

  const doShare = async () => {
    try {
      const r = await shareFile(chapter.chapterId, pack?.version ?? chapter.version);
      setMsg(t(r === "shared" ? "share.shared" : r === "downloaded" ? "share.downloaded" : "share.cancelled"));
    } catch {
      setMsg(t("share.failed"));
    }
  };

  const lang = pack?.manifest.targetLanguage ?? app.classRow?.language;
  return (
    <li className={`card chapter-card${pack ? " opens" : ""}`} onClick={(e) => { if (pack && !(e.target as HTMLElement).closest("button, a, input, select")) learn(); }}>
      <div className="chapter-top">
        <span className="chapter-no" aria-hidden="true">{String(index).padStart(2, "0")}</span>
        <div className="chapter-head">
          <h3>{chapter.title}</h3>
          {nativeTitle && nativeTitle !== chapter.title && <p className="chapter-native" lang={lang}>{nativeTitle}</p>}
        </div>
      </div>
      <p className="chapter-meta">
        {pack && <span className="badge ok">✓ {t("chapter.ready")}</span>}
        {pack && !progress?.opened && <span className="badge info">{t("chapter.new")}</span>}
        {update && <span className="badge warn">{t("chapter.update_chip")}</span>}
        <span className="muted small">
          {t("chapter.version", { v: pack?.version ?? chapter.version })} ·{" "}
          {pack ? t("chapter.size_installed", { size: formatBytes(pack.manifest.files.filter((f) => f.role === "client" && (pack.audioReady || !isAudioClip(f.path))).reduce((n, f) => n + f.bytes, 0)) }) : sizes ? t("chapter.size_core", { size: formatBytes(sizes.core), audio: formatBytes(sizes.audio) }) : t("chapter.size_all", { size: formatBytes(chapter.clientBytes) })}
        </span>
      </p>
      {pack && path && progress?.opened && (
        <ul className="path-mini">
          {path.steps.map((x) => (
            <li key={x.id} className={x.done ? "done" : path.next === x.id ? "now" : ""}>
              {t(`step.short.${x.id}`)}
              {x.done && <span className="sr-only">, {t("step.done")}</span>}
            </li>
          ))}
        </ul>
      )}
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
          <button type="button" className="btn ghost wide" disabled={!!prog || !app.online} onClick={() => void app.install(chapter)}>
            <Icon name="download" size={20} /> {installing ? t("install.resume") : t("install.download")}
          </button>
        )}
        {pack && update && (
          <button type="button" className="btn wide" disabled={!!prog || !app.online} onClick={() => void app.install(chapter)}>
            {t("install.update")}
          </button>
        )}
        {pack && (
          <button type="button" className={update ? "btn ghost wide" : "btn wide"} onClick={() => (step && path ? go(stepRoute(chapter.chapterId, path, progress?.lastParagraph)) : learn())}>
            {step ? `${t("learn.continue")}: ${t(`step.${step}`)}` : t("chapter.open")} <Icon name="arrow" size={20} />
          </button>
        )}
      </div>
      {pack && step && (
        <button type="button" className="link-btn see-all" onClick={learn}>{t("learn.see_all")} ›</button>
      )}
      {pack && ((!pack.audioReady && audioSize > 0) || redistributable) && (
        <div className="more-menu">
          {!pack.audioReady && audioSize > 0 && (
            <button type="button" className="btn ghost pill" disabled={!!prog || !app.online} onClick={() => void app.downloadAudio(chapter.chapterId)}>
              <Icon name="listen" size={20} /> {t("audio.download", { size: formatBytes(audioSize) })}
            </button>
          )}
          {redistributable && (
            <button type="button" className="btn ghost pill" onClick={() => void doShare()}>
              <Icon name="share" size={20} /> {t("share.export")}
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

interface Next {
  title: string;
  quote: string;
  lang: string;
  num: number;
  pct: number;
  to: string;
}
interface ReviewDue {
  n: number;
  min: number;
}

const reviewTitle = (n: number) => (n === 1 ? t("today.review_one") : t("today.review", { n }));

/** What to do next, built only from data on this phone (plan 4.2): the chapter to carry on with, today's review, and a reply from the teacher. */
function Today() {
  const app = useApp();
  const replies = useReplies();
  const progress = useLive(() => db.progress.toArray(), [], []);
  const reviewed = useLive(async () => { const r = await db.reviews.orderBy("due").toArray(); return `${r.length}:${Math.max(0, ...r.map((x) => x.reviewedAt))}`; }, [], "");
  const [state, setState] = useState<{ next?: Next; review?: ReviewDue } | null>(null);
  const newPerDay = app.profile.prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY;
  const key = `${app.packs.map((p) => `${p.chapterId}@${p.version}`).join()}|${progress.map((p) => JSON.stringify([p.chapterId, p.lastParagraph, p.lastOpenedAt, p.seen?.length, p.mapSeen?.length, p.cardsPlace?.at, p.quizPlace?.at, p.quizDone, Object.keys(p.flashRatings).length])).join()}|${reviewed}|${newPerDay}`;

  useEffect(() => {
    let live = true;
    void (async () => {
      const out: { next?: Next; review?: ReviewDue } = {};
      const byRecent = [...progress].filter((p) => p.lastOpenedAt && app.packs.some((k) => k.chapterId === p.chapterId)).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""));
      const last = byRecent[0];
      const lastPack = last && app.packs.find((p) => p.chapterId === last.chapterId);
      if (last && lastPack) {
        const [content, study, mindmap] = await Promise.all([
          getJson<Content>(lastPack.chapterId, lastPack.version, "content.json"),
          getJson<Study>(lastPack.chapterId, lastPack.version, "study.json"),
          getJson<Mindmap>(lastPack.chapterId, lastPack.version, "mindmap.json"),
        ]);
        const paragraphs = content?.paragraphs ?? [];
        const para = paragraphs.find((p) => p.id === last.lastParagraph) ?? paragraphs[0];
        out.next = {
          title: lastPack.manifest.title,
          quote: content?.title.target ?? "",
          lang: lastPack.manifest.targetLanguage,
          num: Math.max(1, (app.classRow?.index.chapters.findIndex((c) => c.chapterId === lastPack.chapterId) ?? 0) + 1),
          pct: percentRead(last, paragraphs.map((p) => p.id)),
          to: content && study && mindmap ? stepRoute(lastPack.chapterId, chapterSteps(content, study, mindmap, last), para?.id) : chapterPath(lastPack.chapterId),
        };
      }
      // One review item for everything FSRS says is due today, plus today's new items (plan 6.1).
      const sets = await loadStudySets(app.packs);
      const rows = await db.reviews.toArray();
      const opened = await openedChapters();
      const now = Date.now();
      const queue = buildQueue(rows, sets.filter((x) => opened.has(x.pack.chapterId)).flatMap((x) => newCandidates(x.pack.chapterId, x.study)), liveKeys(new Map(sets.map((x) => [x.pack.chapterId, x.live]))), now, newPerDay);
      if (queue.length) out.review = { n: queue.length, min: Math.max(1, Math.round((queue.length * 20) / 60)) };
      if (live) setState(out);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!state || !app.packs.length) return null;
  const { next, review } = state;
  const empty = !next && !review && replies.unseen === 0;
  return (
    <div role="region" aria-label={t("today.title")} className="today-stack">
      {next && (
        <section className="card upnext" aria-labelledby="upnext-h">
          <p id="upnext-h" className="eyebrow-line">{t("today.upnext")}</p>
          <h2>{next.title}</h2>
          {next.quote && <p className="upnext-quote" lang={next.lang}>“{next.quote}”</p>}
          <p className="muted small">{t("today.progress", { n: next.num, pct: next.pct })}</p>
          <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={next.pct} aria-label={t("today.progress", { n: next.num, pct: next.pct })}>
            <span style={{ width: `${next.pct}%` }} />
          </div>
          <button type="button" className="btn upnext-btn" onClick={() => go(next.to)} aria-label={`${t("home.continue_btn")}: ${next.title}`}>
            {t("home.continue_btn")} <Icon name="arrow" size={20} />
          </button>
        </section>
      )}
      {(review || replies.unseen > 0) && (
        <div className="today-tiles">
          {review && (
            <section className="card tile-card" aria-labelledby="rev-h">
              <span className="tile-ic" data-tone="review" aria-hidden="true"><Icon name="flashcards" size={26} /></span>
              <div className="tile-text">
                <h3 id="rev-h">{reviewTitle(review.n)}</h3>
                <p className="muted small">{t("today.min", { n: review.min })}</p>
              </div>
              <button type="button" className="btn ghost wide" onClick={() => go("/review")} aria-label={`${t("today.start")}: ${reviewTitle(review.n)}`}>{t("today.start")}</button>
            </section>
          )}
          {replies.unseen > 0 && (
            <section className="card tile-card" aria-labelledby="rep-h">
              <span className="tile-ic" data-tone="reply" aria-hidden="true"><Icon name="ask" size={26} /></span>
              <div className="tile-text">
                <h3 id="rep-h">{t("today.reply_tile")}</h3>
                <p className="muted small">{t(replies.unseen === 1 ? "today.reply_one" : "today.reply_many", { n: replies.unseen })}</p>
              </div>
              <button type="button" className="btn ghost wide" onClick={() => go(replies.to)} aria-label={`${t("today.read")}: ${t("today.reply_tile")}`}>{t("today.read")}</button>
            </section>
          )}
        </div>
      )}
      {empty && <p className="card muted">{t("today.clear")}</p>}
    </div>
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

  const copyCode = () => void navigator.clipboard?.writeText(row.classCode).then(() => app.say(t("home.copied")), () => app.say(row.classCode));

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
            <p className="class-line">
              {[row.index.subject, t("home.grade", { n: row.index.grade }), languageName(row.language, getLang()), row.index.teacherName].filter(Boolean).join(" · ")}
            </p>
            <button type="button" className="code-pill" onClick={copyCode} aria-label={`${t("home.code")} ${row.classCode}. ${t("home.copy")}`}>
              {t("home.code_pill", { code: row.classCode })} <Icon name="copy" size={16} />
            </button>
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
                <button type="button" className="btn wide" onClick={() => go(chapterPath(p.chapterId))}>{t("chapter.open")} <Icon name="arrow" size={20} /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="card import-card">
        <h2><Icon name="folder" size={24} /> {t("import.title")}</h2>
        <p className="muted small">{t("import.help")}</p>
        <input ref={fileRef} id="import-file" type="file" accept=".zip,application/zip" className="sr-only" aria-label={t("import.button")} tabIndex={-1} onChange={(e) => void onFile(e.target.files?.[0])} />
        <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
          <Icon name="file" size={20} /> {t("import.button")}
        </button>
        {msg && <p role="status">{msg}</p>}
      </div>
    </div>
  );
}
