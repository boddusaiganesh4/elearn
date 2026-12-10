import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { db, getJson } from "../db/db";
import { t } from "../i18n";
import type { Study } from "../lib/types";
import { useApp } from "../state/app";
import { useLive } from "../state/hooks";
import { chapterPath, go } from "../state/router";

interface Row {
  chapterId: string;
  title: string;
  lang: string;
  quizRight: number;
  quizTotal: number;
  cardsKnown: number;
  cardsTotal: number;
  words: number;
  asked: number;
  opened: boolean;
}

function Meter({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className="meter">
      <div className="meter-label">
        <span>{label}</span>
        <span className="muted small">{t("progress.of", { value, max })}</span>
      </div>
      <div className="meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={t("progress.of", { value, max })}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** What you know now, per chapter (plan 4.2). Computed on this device only; no ranks, no streaks. */
export function Progress() {
  const app = useApp();
  const progress = useLive(() => db.progress.toArray(), [], []);
  const answers = useLive(() => db.answers.toArray(), [], []);
  const [rows, setRows] = useState<Row[] | null>(null);
  const key = `${app.packs.map((p) => `${p.chapterId}@${p.version}`).join()}|${progress.map((p) => `${p.quizResults.length}:${Object.keys(p.flashRatings).length}:${p.savedWords.length}`).join()}|${answers.length}`;

  useEffect(() => {
    let live = true;
    void (async () => {
      const out: Row[] = [];
      for (const pack of app.packs) {
        const study = await getJson<Study>(pack.chapterId, pack.version, "study.json");
        const prog = progress.find((p) => p.chapterId === pack.chapterId);
        const right = new Set((prog?.quizResults ?? []).filter((r) => r.correct).map((r) => r.quizId)).size;
        out.push({
          chapterId: pack.chapterId, title: pack.manifest.title, lang: pack.manifest.targetLanguage,
          quizRight: right, quizTotal: study?.quiz.length ?? 0,
          cardsKnown: Object.values(prog?.flashRatings ?? {}).filter((r) => r === "good").length, cardsTotal: study?.flashcards.length ?? 0,
          words: prog?.savedWords.length ?? 0, asked: answers.filter((a) => a.chapterId === pack.chapterId).length, opened: !!prog?.opened,
        });
      }
      if (live) setRows(out);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className="pad progress-page">
      <h1>{t("progress.title")}</h1>
      <p className="muted">{t("progress.local")}</p>
      {rows === null && <div className="skeleton" role="status" aria-label={t("common.loading")} />}
      {rows?.length === 0 && (
        <div className="card empty-state">
          <p>{t("progress.empty")}</p>
          <button type="button" className="btn" onClick={() => go("/")}>{t("nav.home")}</button>
        </div>
      )}
      <ul className="cards progress-list">
        {rows?.map((r) => (
          <li key={r.chapterId} className="card">
            <div className="row between">
              <h2 lang={r.lang}>{r.title}</h2>
              {!r.opened && <span className="badge info">{t("chapter.new")}</span>}
            </div>
            <Meter label={t("progress.quiz")} value={r.quizRight} max={r.quizTotal} />
            <Meter label={t("progress.cards")} value={r.cardsKnown} max={r.cardsTotal} />
            <p className="muted small">{t("progress.words_asked", { words: r.words, asked: r.asked })}</p>
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => go(chapterPath(r.chapterId, "quiz"))}>
                <Icon name="quiz" size={18} /> {t("tile.quiz")}
              </button>
              <button type="button" className="btn ghost" onClick={() => go(chapterPath(r.chapterId, "cards"))}>
                <Icon name="flashcards" size={18} /> {t("tile.flashcards")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
