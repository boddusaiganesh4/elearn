"use client";

/** The sections of the checking screen, each arranged the way a student meets it. */
import { Fragment, useState } from "react";
import { Dictate, DictateNote, ErrorAlert } from "@/components/common";
import { StatusMark, TermPanel, useSentenceUndo } from "@/components/editors";
import { FigureImage } from "@/components/FigureImage";
import { Icon } from "@/components/icons";
import { useBook } from "@/components/PageViewer";
import { Field, issueFor, useReview } from "@/components/review/Field";
import { t, type Key } from "@/i18n";
import { plainText } from "@/lib/web/markers";
import { flagSentence, rejectTerm, termsIn, verifySentence } from "@/lib/web/review";
import { lineValue, setLine } from "@/lib/web/reviewLines";
import { useLinePlayer } from "@/lib/web/speech";
import type { Draft, LessonLine, PageInfo, PageMode, Paragraph, Sentence } from "@/lib/types";

export type Level = "standard" | "simple";
/** What the teacher is looking at, for the phone beside the editor. */
export type At = { card: number; question: number; page: number; topic: number };

/** A line is worth a box when this chapter has it in any of the languages being compared. */
function useHas() {
  const { draft, code, own, english } = useReview();
  return (path: string) => english.has(path) || !!lineValue(draft, code, path) || !!lineValue(draft, own, path);
}

const jumpTo = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start" });

// ------------------------------------------------------------------ read

type Group = { key: string; n?: number; page?: PageInfo; paragraphs: Paragraph[] };

/** The paragraphs page by page; a chapter from pasted text is cut at its headings instead. */
export function pageGroups(d: Draft): Group[] {
  const out: Group[] = [];
  for (const p of d.content.paragraphs) {
    const last = out[out.length - 1];
    const fresh = !last || (p.page !== undefined ? last.n !== p.page : p.kind === "heading");
    if (fresh) out.push({ key: p.page !== undefined ? `page-${p.page}` : p.id, n: p.page, page: d.content.pages?.find((x) => x.n === p.page), paragraphs: [p] });
    else last.paragraphs.push(p);
  }
  return out;
}

export function ReadView({ level, target, onTarget, onPage }: { level: Level; target?: string; onTarget: (sentenceId: string) => void; onPage: (n: number) => void }) {
  const review = useReview();
  const { draft, code, own, readOnly, update } = review;
  const book = useBook();
  const has = useHas();
  const { history, remember, forget } = useSentenceUndo(draft.draftId);
  const [openTerm, setOpenTerm] = useState<{ sentence: string; termId: string } | null>(null);
  const groups = pageGroups(draft);
  const paged = groups.filter((g) => g.n !== undefined);
  const label = (g: Group) => g.page?.label ?? String(g.n);
  const wanted = (g: Group) => g.paragraphs.some((p) =>
    p.sentences.some((s) => issueFor(review, `sentences/${s.id}/${level}`)) || (p.figureId ? !!issueFor(review, `figures/${p.figureId}/alt`) : false));
  const otherLevel = level === "standard" ? "simple" : "standard";
  const hidden = draft.content.paragraphs.flatMap((p) => p.sentences).filter((s) => review.issues.has(`sentences/${s.id}/${otherLevel}`) && !issueFor(review, `sentences/${s.id}/${level}`)).length;

  function bar(s: Sentence) {
    const key = `${s.id}:${level}`;
    const path = `sentences/${s.id}/${level}`;
    const setText = (text: string) => update((d) => setLine(d, code, path, text));
    const undoTo = [...(history[key] ?? [])].reverse().find((x) => x !== s[level]);
    const flagged = s.status === "flagged";
    return (
      <>
        <div className="rv-bar">
          <StatusMark status={s.status} />
          {!readOnly && s.status !== "verified" && <button type="button" onClick={() => update((d) => verifySentence(d, s.id))}>{t("markVerified")} <kbd>V</kbd></button>}
          {!readOnly && <button type="button" aria-pressed={flagged} onClick={() => update((d) => flagSentence(d, s.id))}>{flagged ? t("unflag") : t("flagColleague")} <kbd>F</kbd></button>}
          {!readOnly && undoTo !== undefined && <button type="button" onClick={() => { setText(undoTo); forget(key, undoTo); }}>{t("undoSentence")}</button>}
          {!readOnly && <Dictate compact lang={code} onText={(x) => { remember(key, s[level]); setText(`${s[level]} ${x}`.trim()); }} />}
          {termsIn(s[level]).map((id) => (
            <button type="button" key={id} className="rv-term" aria-expanded={openTerm?.sentence === s.id && openTerm.termId === id}
              onClick={() => setOpenTerm(openTerm?.termId === id && openTerm.sentence === s.id ? null : { sentence: s.id, termId: id })}>
              <Icon name="tag" size={13} /> <span lang="en">{draft.glossary.terms.find((x) => x.id === id)?.en ?? id}</span>
            </button>
          ))}
        </div>
        {openTerm?.sentence === s.id && <TermPanel draft={draft} update={update} readOnly={readOnly} termId={openTerm.termId} onClose={() => setOpenTerm(null)} />}
      </>
    );
  }

  return (
    <>
      {paged.length > 1 && (
        <nav className="rv-pagejump" aria-label={t("tabPages")}>
          {paged.map((g) => (
            <button type="button" key={g.key} className={wanted(g) ? "has" : undefined} aria-label={t("pageN", { p: label(g) })} onClick={() => { onPage(g.n!); jumpTo(`rv-${g.key}`); }}>{label(g)}</button>
          ))}
        </nav>
      )}
      {hidden > 0 && <p className="rv-note">{t(level === "standard" ? "rvSimpleToo" : "rvStandardToo", { n: hidden })}</p>}
      {code === own && !readOnly && <DictateNote />}
      <section className="rv-card">
        <p className="rv-label">{t("rvChapterTitle")}</p>
        <Field path="title/title" size="big" label={t("rvChapterTitle")} />
      </section>
      {groups.map((g) => (
        <section className="rv-card" key={g.key} id={`rv-${g.key}`} data-page={g.n}>
          {g.n !== undefined && (
            <div className="rv-card-head">
              <h3>{t("pageN", { p: label(g) })}</h3>
              {g.page && g.page.mode !== "explain" && <span className="chip">{t(g.page.mode === "short" ? "rvShortened" : "rvLeftOut")}</span>}
              {book && g.page && <button type="button" className="rv-quiet" onClick={() => book.open(g.n!)}><Icon name="file" size={15} /> {t("rvBookPage")}</button>}
            </div>
          )}
          {g.paragraphs.map((p) => {
            const equation = p.kind === "equation" ? draft.content.equations?.find((e) => e.id === p.equationId) : undefined;
            return (
              <div key={p.id} id={`para-${p.id}`} className={`rv-para${p.figureId ? "" : " nofig"}${p.kind === "heading" ? " heading" : ""}`}>
                <div>
                  {equation ? (
                    <>
                      <code className="rv-latex">{equation.latex}</code>
                      {equation.spoken.map((_, i) => <Field key={i} path={`equations/${equation.id}/spoken/${i}`} label={t("enEquations")} />)}
                    </>
                  ) : p.sentences.map((s) => (
                    <div key={s.id} id={`sent-${s.id}`} tabIndex={-1} className={`rv-sent${target === s.id ? " target" : ""}`} onFocus={() => onTarget(s.id)}>
                      <Field id={`s-${s.id}`} path={`sentences/${s.id}/${level}`} label={t(level === "standard" ? "levelStandard" : "levelSimple")} onFocus={() => { if (code === own) remember(`${s.id}:${level}`, s[level]); }} />
                      {code === own && target === s.id && bar(s)}
                    </div>
                  ))}
                </div>
                {p.figureId && (
                  <figure>
                    <FigureImage id={p.figureId} alt={plainText(lineValue(draft, code, `figures/${p.figureId}/alt`))} lang={code} />
                    <figcaption>
                      <Field path={`figures/${p.figureId}/alt`} size="small" label={t("enAlt")} />
                      {has(`figures/${p.figureId}/longDescription`) && (
                        <details>
                          <summary>{t("previewLongDescription")}</summary>
                          <Field path={`figures/${p.figureId}/longDescription`} size="small" label={t("enLong")} />
                        </details>
                      )}
                    </figcaption>
                  </figure>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ mind map

export function MapView() {
  const { draft } = useReview();
  const has = useHas();
  const nodes = draft.mindmap.nodes;
  const root = nodes.find((n) => n.parentId === null);
  if (!root) return <p className="rv-empty">{t("rvNothingHere")}</p>;
  const kids = (id: string) => nodes.filter((n) => n.parentId === id);

  const node = (id: string, exam: boolean | undefined, main: boolean) => (
    <div className={main ? "rv-node main" : "rv-node"}>
      <Field path={`mindmap/${id}/label`} size={main ? "big" : undefined} label={t("enLabel")} />
      {has(`mindmap/${id}/definition`) && <Field path={`mindmap/${id}/definition`} label={t("enDefinition")} />}
      {has(`mindmap/${id}/example`) && (
        <>
          <p className="rv-label">{t("rvExample")}</p>
          <Field path={`mindmap/${id}/example`} size="small" label={t("rvExample")} />
        </>
      )}
      {exam && <span className="chip">{t("rvExam")}</span>}
    </div>
  );

  return (
    <>
      <div className="rv-map-root">{node(root.id, root.examImportant, true)}</div>
      <div className="rv-branches">
        {kids(root.id).map((b, i) => (
          <section className="rv-branch" key={b.id} style={{ "--a": `var(--accent-${(i % 6) + 1})` } as React.CSSProperties}>
            {node(b.id, b.examImportant, true)}
            {kids(b.id).map((c) => (
              <Fragment key={c.id}>
                {node(c.id, c.examImportant, false)}
                {kids(c.id).map((x) => <Fragment key={x.id}>{node(x.id, x.examImportant, false)}</Fragment>)}
              </Fragment>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ flashcards

export function CardsView() {
  const { draft } = useReview();
  const cards = draft.study.flashcards;
  if (!cards.length) return <p className="rv-empty">{t("noCards")}</p>;
  return (
    <div className="rv-grid">
      {cards.map((c, i) => (
        <article className="rv-card rv-flash" key={c.id} data-card={i}>
          <div className="front">
            <span className="rv-num">{t("rvCardN", { n: i + 1, total: cards.length })}</span>
            <Field path={`flashcards/${c.id}/front`} size="big" label={t("cardFront")} />
          </div>
          <div className="back"><Field path={`flashcards/${c.id}/back`} label={t("cardBack")} /></div>
        </article>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ quiz

export function QuizView({ onQuestion }: { onQuestion: (i: number) => void }) {
  const review = useReview();
  const { draft, code, own, readOnly, update } = review;
  const has = useHas();
  const quiz = draft.study.quiz;
  if (!quiz.length) return <p className="rv-empty">{t("noQuiz")}</p>;
  const wanted = (id: string) => [...review.issues.keys()].some((p) => p.startsWith(`quiz/${id}/`));
  return (
    <>
      <nav className="rv-qnav" aria-label={t("tileQuiz")}>
        {quiz.map((q, i) => (
          <button type="button" key={q.id} className={wanted(q.id) ? "has" : undefined} aria-label={t("rvQuestionN", { n: i + 1, total: quiz.length })} onClick={() => { onQuestion(i); jumpTo(`rv-q-${i}`); }}>{i + 1}</button>
        ))}
      </nav>
      {quiz.map((q, i) => (
        <article className="rv-card" key={q.id} id={`rv-q-${i}`} data-q={i}>
          <div className="rv-card-head"><span className="chip">{t("rvQuestionN", { n: i + 1, total: quiz.length })}</span></div>
          <Field path={`quiz/${q.id}/stem`} size="big" label={t("quizStem")} />
          {q.options.map((o) => {
            const right = o.id === q.correctOptionId;
            const letter = o.id.toUpperCase();
            const mark = right ? <Icon name="tick" size={15} /> : letter;
            return (
              <div className={`rv-opt${right ? " right" : ""}`} key={o.id}>
                {code === own && !readOnly && !right ? (
                  <button type="button" className="rv-letter" title={t("rvMakeRight", { letter })} aria-label={t("rvMakeRight", { letter })}
                    onClick={() => update((d) => { const item = d.study.quiz.find((x) => x.id === q.id); if (item) item.correctOptionId = o.id; })}>{mark}</button>
                ) : <span className="rv-letter">{mark}{right && <span className="sr-only">{t("quizCorrectChip")}</span>}</span>}
                <div>
                  <Field path={`quiz/${q.id}/options/${o.id}/text`} label={t("quizOption", { id: letter })} />
                  {has(`quiz/${q.id}/options/${o.id}/ifChosen`) && (
                    <div className="rv-if">
                      <span>{t("rvIfPicked")}</span>
                      <Field path={`quiz/${q.id}/options/${o.id}/ifChosen`} size="small" label={t("quizIfChosen")} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {has(`quiz/${q.id}/hint`) && <><p className="rv-label">{t("quizHint")}</p><Field path={`quiz/${q.id}/hint`} size="small" label={t("quizHint")} /></>}
          {has(`quiz/${q.id}/explanation`) && <><p className="rv-label">{t("quizExplanation")}</p><Field path={`quiz/${q.id}/explanation`} size="small" label={t("quizExplanation")} /></>}
        </article>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ summary, worked examples, tables

export function SummaryView() {
  const { draft } = useReview();
  return (
    <>
      <section className="rv-card">
        <div className="rv-card-head"><h3>{t("rvMinute")}</h3></div>
        <Field path="summary/text" label={t("tileSummary")} />
      </section>
      {(draft.study.workedExamples ?? []).map((w) => (
        <section className="rv-card" key={w.id}>
          <p className="rv-label">{t("rvWorked")}</p>
          <Field path={`workedExamples/${w.id}/title`} size="big" label={t("enTitle")} />
          <ol className="rv-steps">
            {w.steps.map((_, i) => <li key={i}><Field path={`workedExamples/${w.id}/steps/${i}`} label={t("enStep", { n: i + 1 })} /></li>)}
          </ol>
        </section>
      ))}
      {(draft.study.comparisonTables ?? []).map((tb) => (
        <section className="rv-card" key={tb.id}>
          <p className="rv-label">{t("rvTable")}</p>
          <Field path={`comparisonTables/${tb.id}/title`} size="big" label={t("tableTitle")} />
          <div className="rv-scroll">
            <table className="rv-table">
              <thead><tr>{tb.columns.map((_, c) => <th key={c} scope="col"><Field path={`comparisonTables/${tb.id}/columns/${c}`} label={t("columnN", { n: c + 1 })} /></th>)}</tr></thead>
              <tbody>
                {tb.rows.map((row, r) => (
                  <tr key={r}>{row.map((_, c) => <td key={c}><Field path={`comparisonTables/${tb.id}/rows/${r}/${c}`} label={t("cellN", { row: r + 1, column: c + 1 })} /></td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ words

export function WordsView() {
  const { draft, code, own, readOnly, update } = useReview();
  const [sure, setSure] = useState("");
  const terms = draft.glossary.terms;
  if (!terms.length) return <p className="rv-empty">{t("noTerms")}</p>;
  return (
    <div className="rv-grid">
      {terms.map((g) => (
        <article className="rv-card" key={g.id}>
          <div className="rv-card-head">
            <span className="chip" lang="en">{g.en}</span>
            <span className={`chip ${g.status === "locked" ? "ok" : "warn"}`}>{g.status === "locked" ? t("termLocked") : t("termProposed")}</span>
            {code === own && !readOnly && g.status === "proposed" && (sure === g.id
              ? <button type="button" className="small danger" onClick={() => { update((d) => rejectTerm(d, g.id)); setSure(""); }}>{t("rvRemoveSure")}</button>
              : <button type="button" className="rv-quiet" onClick={() => setSure(g.id)}>{t("rvRemoveWord")}</button>)}
          </div>
          <Field path={`glossary/${g.id}/localized`} size="big" label={g.en} />
          <p className="rv-label">{t("rvMeaning")}</p>
          <Field path={`glossary/${g.id}/definition`} label={t("enDefinition")} />
          <p className="rv-label">{t("rvExample")}</p>
          <Field path={`glossary/${g.id}/example`} size="small" label={t("enExample")} />
        </article>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ listen

export function ListenView({ basePath, open, onToggle }: { basePath: string; open: ReadonlySet<string>; onToggle: (topicId: string, index: number) => void }) {
  const review = useReview();
  const { draft, code } = review;
  const [error, setError] = useState<unknown>(null);
  const player = useLinePlayer(`${basePath}/draft/lesson/speech`, setError, code === "en" ? undefined : code);
  const lesson = draft.lesson;
  if (!lesson) return <p className="rv-empty">{t("rvNoLesson")}</p>;
  const name = (who: LessonLine["speaker"]) => lineValue(draft, code, `speakers/${who}`) || lesson.speakers[who];

  const bubble = (l: LessonLine) => {
    const playing = player.now?.id === l.id;
    const said = plainText(lineValue(draft, code, `lesson/${l.id}/text`));
    return (
      <div className={`rv-bubble ${l.speaker}`} key={l.id}>
        <span className="who" aria-hidden="true">{t(l.speaker === "teacher" ? "rvTeacherLetter" : "rvStudentLetter")}</span>
        <div className="say">
          <div className="by">
            <span lang={code}>{name(l.speaker)}</span>
            <button type="button" className="rv-quiet" disabled={!said} aria-label={`${t(playing ? "lgStop" : "lgListen")}: ${said.slice(0, 40)}`}
              onClick={() => (playing ? player.stop() : void player.play([{ ...l, text: said }]))}>
              <Icon name={playing ? "pause" : "play"} size={13} /> {t(playing ? "lgStop" : "lgListen")}
            </button>
          </div>
          <Field path={`lesson/${l.id}/text`} label={t("lsSays", { name: name(l.speaker) })} />
        </div>
      </div>
    );
  };

  return (
    <>
      <ErrorAlert error={error} />
      <section className="rv-card">
        <p className="rv-label">{t("lgSecSpeakers")}</p>
        <div className="rv-voices">
          <Field path="speakers/teacher" label={t("rvTeacherName")} />
          <Field path="speakers/student" label={t("rvStudentName")} />
        </div>
      </section>
      {lesson.topics.map((x, i) => {
        const lines = [...x.lines, ...x.again];
        const left = lines.filter((l) => review.issues.has(`lesson/${l.id}/text`)).length + (review.issues.has(`topics/${x.id}/title`) ? 1 : 0);
        const shown = open.has(x.id);
        return (
          <section className="rv-card rv-topic" key={x.id} data-topic={i}>
            <button type="button" className="rv-topic-head" aria-expanded={shown} onClick={() => onToggle(x.id, i)}>
              <Icon name="chevron" size={16} />
              <span lang={code}>{lineValue(draft, code, `topics/${x.id}/title`) || x.title}</span>
              <span className={left ? "chip warn" : "chip"}>{left ? t("rvToCheckN", { n: left }) : t("rvLines", { n: lines.length })}</span>
            </button>
            {shown && (
              <>
                <Field path={`topics/${x.id}/title`} size="small" label={t("enTitle")} />
                {x.lines.map(bubble)}
                {x.again.length > 0 && <p className="rv-label">{t("lsAgainTitle")}</p>}
                {x.again.map(bubble)}
              </>
            )}
          </section>
        );
      })}
    </>
  );
}

// ------------------------------------------------------------------ ask

export function AskView() {
  const { draft, english } = useReview();
  const items = draft.qa.items;
  if (!items.length) return <p className="rv-empty">{t("noQa")}</p>;
  return (
    <>
      {items.map((q) => {
        let ways = q.questions.length;
        while (english.has(`qa/${q.id}/questions/${ways}`)) ways++;
        return (
          <article className="rv-card" key={q.id}>
            <p className="rv-label">{t("rvMayAsk")}</p>
            {Array.from({ length: ways }, (_, i) => <Field key={i} path={`qa/${q.id}/questions/${i}`} size="big" label={t("qaWayN", { n: i + 1 })} />)}
            <p className="rv-label">{t("rvSavedAnswer")}</p>
            <Field path={`qa/${q.id}/answer`} label={t("qaAnswer")} />
          </article>
        );
      })}
    </>
  );
}

// ------------------------------------------------------------------ book pages

const MODE: Record<PageMode, Key> = { explain: "modeExplain", short: "modeShort", skip: "modeSkip" };

export function PagesView({ busyPage, onRewrite }: { busyPage: number | null; onRewrite: (page: number, mode: PageMode) => Promise<void> }) {
  const { draft, code, own, readOnly } = useReview();
  const book = useBook();
  const [asked, setAsked] = useState<{ page: number; mode: PageMode } | null>(null);
  const [error, setError] = useState<unknown>(null);

  async function remake(page: number, mode: PageMode) {
    setError(null);
    setAsked(null);
    try { await onRewrite(page, mode); } catch (e) { setError(e); }
  }

  return (
    <>
      <ErrorAlert error={error} />
      <div className="rv-sheets">
        {(draft.content.pages ?? []).map((p) => {
          const mode = asked?.page === p.n ? asked.mode : p.mode;
          return (
            <article className="rv-card" key={p.n} data-page={p.n}>
              {book && (
                <button type="button" className="rv-sheet" aria-label={t("rvOpenPage", { p: p.label })} onClick={() => book.open(p.n)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- served behind sign-in, at its own size */}
                  <img src={book.src(p.n)} alt="" loading="lazy" />
                </button>
              )}
              <div className="rv-card-head">
                <b>{t("pageN", { p: p.label })}</b>
                {code === own && !readOnly ? (
                  <select aria-label={`${t("studentsGet")}: ${t("pageN", { p: p.label })}`} value={mode} disabled={busyPage !== null}
                    onChange={(e) => setAsked(e.target.value === p.mode ? null : { page: p.n, mode: e.target.value as PageMode })}>
                    {(Object.keys(MODE) as PageMode[]).map((m) => <option key={m} value={m}>{t(MODE[m])}</option>)}
                  </select>
                ) : <span className={p.mode === "explain" ? "chip ok" : "chip"}>{t(MODE[p.mode])}</span>}
              </div>
              {asked?.page === p.n && (
                <div className="notice" role="alert">
                  <p>{t("pageRemake", { p: p.label, mode: t(MODE[asked.mode]) })}</p>
                  <div className="row">
                    <button type="button" className="primary small" onClick={() => void remake(p.n, asked.mode)}>{t("pageRemakeGo")}</button>
                    <button type="button" className="small" onClick={() => setAsked(null)}>{t("cancel")}</button>
                  </div>
                </div>
              )}
              {busyPage === p.n && <p role="status">{t("pageRemaking", { p: p.label })}</p>}
              <Field path={`pages/${p.n}/title`} label={t("pageTitle")} />
              {p.reason && <p className="rv-why-page" lang="en">{p.reason}</p>}
            </article>
          );
        })}
      </div>
    </>
  );
}
