import { Icon } from "../components/Icon";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ask } from "../components/Ask";
import { Dialog } from "../components/Dialog";
import { Reader } from "../components/Reader";
import { Study } from "../components/Study";
import { getJson, readyPack, updateProgress } from "../db/db";
import { t } from "../i18n";
import type { AudioIndex, Content, Glossary, Mindmap, Qa, ReadingLevel, Study as StudyData } from "../lib/types";
import { useApp } from "../state/app";
import { ChapterContext, type ChapterData, type Tab } from "../state/chapter";
import { go, useReducedMotion } from "../state/hooks";
import { recordEvent, syncNow } from "../sync/outbox";
import { buildIndex } from "../tutor/search";
import { db } from "../db/db";
import { useLive } from "../state/hooks";

async function load(chapterId: string): Promise<ChapterData | null> {
  const pack = await readyPack(chapterId);
  if (!pack) return null;
  const v = pack.version;
  const [content, glossary, study, mindmap, qa, audio] = await Promise.all([
    getJson<Content>(chapterId, v, "content.json"),
    getJson<Glossary>(chapterId, v, "glossary.json"),
    getJson<StudyData>(chapterId, v, "study.json"),
    getJson<Mindmap>(chapterId, v, "mindmap.json"),
    getJson<Qa>(chapterId, v, "qa.json"),
    getJson<AudioIndex>(chapterId, v, "audio.json"),
  ]);
  if (!content || !glossary || !study || !mindmap || !qa) return null;
  return {
    pack, content, glossary, study, mindmap, qa, audio,
    terms: new Map(glossary.terms.map((x) => [x.id, x])),
    index: buildIndex(content, qa),
    classCode: pack.classCode,
  };
}

export function ChapterRoute({ chapterId, initialView }: { chapterId: string; initialView?: string }) {
  const app = useApp();
  const [data, setData] = useState<ChapterData | null | undefined>(undefined);
  const [level, setLevel] = useState<ReadingLevel>(app.profile.prefs.level);
  const [tab, setTab] = useState<Tab>(initialView ? "study" : "chapter");
  const [highlight, setHighlight] = useState<string | null>(null);
  const [term, setTerm] = useState<{ id: string; trigger: HTMLElement | null } | null>(null);
  const [pending, setPending] = useState<{ text: string; nonce: number } | null>(null);
  const reduced = useReducedMotion();
  const nonce = useRef(0);
  const unseen = useLive(() => db.replies.filter((r) => !r.seen).count(), [], 0);
  const packVersion = app.packs.find((p) => p.chapterId === chapterId)?.version;

  useEffect(() => {
    let live = true;
    void load(chapterId).then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [chapterId, packVersion]);

  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!data || opened.current === `${chapterId}@${data.pack.version}`) return;
    opened.current = `${chapterId}@${data.pack.version}`;
    void updateProgress(chapterId, (p) => {
      p.opened = true;
      p.lastOpenedAt = new Date().toISOString();
    });
    void recordEvent("chapter_opened", { readingLevel: level }, { classCode: data.classCode, chapterId, chapterVersion: data.pack.version }).then(() => syncNow(data.classCode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, chapterId]);

  const openParagraph = useCallback(
    (paragraphId: string) => {
      setTab("chapter");
      setHighlight(paragraphId);
      window.setTimeout(() => {
        const el = document.getElementById(`para-${paragraphId}`);
        el?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
        el?.focus({ preventScroll: true });
      }, 60);
    },
    [reduced],
  );

  const recordQuizResult = useCallback(
    (quizId: string, correct: boolean) => {
      if (!data) return;
      const q = data.study.quiz.find((x) => x.id === quizId);
      const hay = `${q?.stem ?? ""} ${q?.options.map((o) => o.text).join(" ") ?? ""}`.toLowerCase();
      const term = data.glossary.terms.some((x) => x.status === "locked" && (hay.includes(x.localized.toLowerCase()) || hay.includes(x.en.toLowerCase())));
      void updateProgress(chapterId, (p) => {
        p.quizResults = [...p.quizResults, { quizId, correct, at: new Date().toISOString(), ladder: app.profile.prefs.ladder, term }];
      });
    },
    [data, chapterId, app.profile.prefs.ladder],
  );

  const ctx = useMemo(
    () =>
      data
        ? {
            data, level,
            setLevel,
            tab, setTab,
            highlight,
            openParagraph,
            openTerm: (id: string, trigger?: HTMLElement | null) => setTerm({ id, trigger: trigger ?? null }),
            askAbout: (question: string) => {
              setTab("ask");
              setPending({ text: question, nonce: ++nonce.current });
            },
            pendingQuestion: pending,
            recordQuizResult,
          }
        : null,
    [data, level, tab, highlight, openParagraph, pending, recordQuizResult],
  );

  if (data === undefined) return <p role="status" className="pad">{t("common.loading")}</p>;
  if (!data || !ctx) {
    return (
      <div className="pad">
        <p>{t("chapter.missing")}</p>
        <button type="button" className="btn" onClick={() => go("/")}>{t("nav.home")}</button>
      </div>
    );
  }

  const termData = term ? data.terms.get(term.id) : undefined;
  const lang = data.content.targetLanguage;

  const saveWord = async (id: string) => {
    await updateProgress(chapterId, (p) => {
      p.savedWords = [...new Set([...p.savedWords, id])];
    });
    await recordEvent("word_saved", { termId: id }, { classCode: data.classCode, chapterId, chapterVersion: data.pack.version });
    app.say(t("terms.saved"));
  };

  return (
    <ChapterContext.Provider value={ctx}>
      <div className="workspace" data-tab={tab}>
        <nav className="tabbar" aria-label={t("tabs.label")}>
          {(["chapter", "ask", "study"] as Tab[]).map((id) => (
            <button
              key={id}
              type="button"
              id={`tab-${id}`}
              className={`tab tab-${id}`}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
            >
              <Icon name={id} size={22} />
              <span>{t(`tab.${id}`)}</span>
              {id === "ask" && unseen > 0 && <span className="dot" aria-label={t("ask.new_replies", { n: unseen })}>{unseen}</span>}
            </button>
          ))}
        </nav>
        <section className="panel panel-chapter" aria-labelledby="tab-chapter">
          <Reader />
        </section>
        <section className="panel panel-ask" aria-labelledby="tab-ask">
          <h2 className="panel-title">{t("tab.ask")}</h2>
          <Ask />
        </section>
        <section className="panel panel-study" aria-labelledby="tab-study">
          <h2 className="panel-title">{t("tab.study")}</h2>
          <Study initialView={initialView} />
        </section>
      </div>
      {term && termData && (
        <Dialog title={termData.localized} trigger={term.trigger} onClose={() => setTerm(null)}>
          <p className="muted" lang="en">
            {termData.en} {termData.status === "locked" ? `· ${t("term.locked")}` : ""}
          </p>
          <p lang={lang}>{termData.definition}</p>
          <p lang={lang}>
            <strong>{t("mm.example")}: </strong>
            {termData.example}
          </p>
          <button type="button" className="btn" onClick={() => void saveWord(termData.id)}>
            {t("terms.save")}
          </button>
        </Dialog>
      )}
    </ChapterContext.Provider>
  );
}
