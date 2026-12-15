"use client";

import { use, useEffect, useState } from "react";
import QRCode from "qrcode";
import { t } from "@/i18n";
import { Blank, PageProblem } from "@/components/Blank";
import { ErrorAlert, Loading } from "@/components/common";
import { FigureBase } from "@/components/FigureImage";
import { Icon } from "@/components/icons";
import { Guide, Lesson } from "@/components/Preview";
import { Rich } from "@/components/tabs/kit";
import { Breadcrumb } from "@/components/ui";
import { ApiProblem, chapterPath, get } from "@/lib/web/api";
import { plainText } from "@/lib/web/markers";
import type { ChapterProject, ClassView, Draft } from "@/lib/types";
import "../../../../../pages.css";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";
type Level = "source" | "standard" | "simple";

/**
 * Printable, accessible handout of the published chapter (plan 6.8). It is the Preview's own lesson and study guide renderer in its
 * "print" mode, so headings, picture descriptions and glossary terms come out exactly as learners get them. The browser's print window
 * saves a PDF that keeps the headings and descriptions (a tagged PDF) because the page is plain, ordered HTML.
 */
export default function HandoutPage({ params }: { params: Promise<{ classCode: string; chapterId: string }> }) {
  const { classCode, chapterId } = use(params);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [chapter, setChapter] = useState<ChapterProject | null>(null);
  const [cls, setCls] = useState<ClassView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [missing, setMissing] = useState<unknown>(null);
  const [qr, setQr] = useState("");
  const [level, setLevel] = useState<Level>("standard");
  const [summary, setSummary] = useState(true);
  const [glossary, setGlossary] = useState(true);
  const [questions, setQuestions] = useState(true);
  const [key, setKey] = useState(false);
  const link = `${LEARNER_ORIGIN}/#/chapter/${chapterId}`;

  useEffect(() => {
    get<ClassView>(`/v1/classes/${classCode}`).then(setCls).catch(() => undefined);
    get<Draft>(`${chapterPath(classCode, chapterId)}/draft/published`).then(setDraft).catch(setError);
    get<ChapterProject>(chapterPath(classCode, chapterId)).then(setChapter).catch(setMissing);
  }, [classCode, chapterId]);
  useEffect(() => { QRCode.toDataURL(link, { margin: 1, width: 360 }).then(setQr).catch(() => setQr("")); }, [link]);

  if (missing) return <PageProblem error={missing} backHref={`/classes/${classCode}`} backLabel={t("openClass")} />;
  const never = error instanceof ApiProblem && error.code === "not_found";
  const className = cls?.name ?? classCode;
  const open = `/classes/${classCode}/chapters/${chapterId}`;
  const lang = draft?.content.targetLanguage ?? "en";
  const title = draft ? (level === "source" ? draft.content.title.source : draft.content.title.target) : chapter?.title ?? chapterId;

  return (
    <div className="page handout-page">
      <div className="no-print">
        <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { href: `/classes/${classCode}`, label: className }, { href: open, label: chapter?.title ?? chapterId }, { label: t("handoutLink") }]} />
        <h1>{t("handoutLink")}</h1>
        <p className="muted">{t("handoutHelp")}</p>
        <ErrorAlert error={never ? null : error} />
        {never ? (
          <div className="card"><Blank icon="eyeOff" level={2} title={t("handoutNoneYet")} /></div>
        ) : (
          <div className="card ho-controls">
            <fieldset>
              <legend>{t("previewLevel")}</legend>
              {([["source", t("levelSource")], ["standard", t("levelStandard")], ["simple", t("levelSimple")]] as [Level, string][]).map(([v, label]) => (
                <label key={v} className="check"><input type="radio" name="ho-level" checked={level === v} onChange={() => setLevel(v)} />{label}</label>
              ))}
            </fieldset>
            <fieldset>
              <legend>{t("handoutParts")}</legend>
              <label className="check"><input type="checkbox" checked={summary} onChange={(e) => setSummary(e.target.checked)} />{t("handoutSummary")}</label>
              <label className="check"><input type="checkbox" checked={glossary} onChange={(e) => setGlossary(e.target.checked)} />{t("handoutGlossary")}</label>
              <label className="check"><input type="checkbox" checked={questions} onChange={(e) => { setQuestions(e.target.checked); if (!e.target.checked) setKey(false); }} />{t("handoutQuestions")}</label>
              <label className="check"><input type="checkbox" checked={key} disabled={!questions} onChange={(e) => setKey(e.target.checked)} />{t("handoutKey")}</label>
            </fieldset>
            <button type="button" className="primary" disabled={!draft} onClick={() => window.print()}><Icon name="printer" size={18} />{t("cardPrint")}</button>
          </div>
        )}
      </div>

      {!never && (!draft ? (error ? null : <Loading />) : (
        <FigureBase.Provider value={`${chapterPath(classCode, chapterId)}/figures/${draft.draftId}`}>
          <article className="ho-sheet" aria-labelledby="ho-title">
            <header className="ho-head">
              <div>
                <h1 id="ho-title" lang={level === "source" ? "en" : lang}>{title}</h1>
                <p>{t("handoutVersion", { v: chapter?.publishedVersion ?? draft.revision, class: className })}</p>
                <p>{t("handoutClassCode", { code: classCode })}</p>
              </div>
              <figure className="ho-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {qr && <img src={qr} alt={t("qrAlt")} width={110} height={110} />}
                <figcaption>{t("handoutScan")}<br /><span className="fine">{link}</span></figcaption>
              </figure>
            </header>

            <section aria-label={title}>
              <Lesson draft={draft} mode="print" level={level} />
            </section>

            {summary && <section><Guide draft={draft} top={2} /></section>}

            {glossary && draft.glossary.terms.length > 0 && (
              <section>
                <h2>{t("handoutGlossary")}</h2>
                <dl className="pv-terms">
                  {draft.glossary.terms.map((g) => (
                    <div key={g.id}>
                      <dt><span lang={lang}>{g.localized}</span> <span lang="en" className="muted">({g.en})</span></dt>
                      <dd lang={lang}>{g.definition}</dd>
                      {g.example && <dd lang={lang}>{g.example}</dd>}
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {questions && draft.study.quiz.length > 0 && (
              <section>
                <h2>{t("handoutQuestions")}</h2>
                <ol className="ho-quiz">
                  {draft.study.quiz.map((q) => (
                    <li key={q.id}>
                      <p lang={lang}><Rich text={q.stem} draft={draft} lang={lang} /></p>
                      <ol type="A" lang={lang}>{q.options.map((o) => <li key={o.id}>{plainText(o.text)}</li>)}</ol>
                    </li>
                  ))}
                </ol>
                {key && (
                  <>
                    <h3>{t("handoutKey")}</h3>
                    <ol className="ho-key">
                      {draft.study.quiz.map((q) => {
                        const at = q.options.findIndex((o) => o.id === q.correctOptionId);
                        return <li key={q.id} lang={lang}>{String.fromCharCode(65 + Math.max(0, at))}. {plainText(q.explanation)}</li>;
                      })}
                    </ol>
                  </>
                )}
              </section>
            )}
          </article>
        </FigureBase.Provider>
      ))}
    </div>
  );
}
