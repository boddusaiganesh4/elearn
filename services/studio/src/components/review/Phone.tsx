"use client";

/** What a student sees of the thing the teacher is looking at, in the chosen language and the chapter's colours. */
import { useState } from "react";
import { coverVars, Art, type Cover } from "@/components/flow/Cover";
import { FigureImage } from "@/components/FigureImage";
import { useReview } from "@/components/review/Field";
import { pageGroups, type At, type Level } from "@/components/review/Sections";
import { useBook } from "@/components/PageViewer";
import { t } from "@/i18n";
import { ownName } from "@/lib/translations";
import { plainText } from "@/lib/web/markers";
import { APP_NAMES, lineValue, type SectionId } from "@/lib/web/reviewLines";

const PATH: SectionId[] = ["text", "mindmap", "flashcards", "quiz"];
const MORE: SectionId[] = ["summary", "glossary", "lesson", "qa"];

export function Phone({ section, level, at, onStep, onSection, cover, className, title, names }: {
  section: SectionId | "home";
  level: Level;
  at: At;
  onStep: (change: Partial<At>) => void;
  onSection: (s: SectionId) => void;
  cover: Cover;
  className: string;
  title: string;
  names: Record<SectionId, string>;
}) {
  const { draft, code } = useReview();
  const book = useBook();
  // What has been tried on this phone; moving to another card or question starts afresh.
  const [flipped, setFlipped] = useState<number | null>(null);
  const [picked, setPicked] = useState<{ question: number; option: string } | null>(null);
  const say = (path: string) => plainText(lineValue(draft, code, path));
  const named = (s: SectionId) => APP_NAMES[code]?.[s] ?? names[s];
  const step = (now: number, by: number, total: number) => (now + by + total) % total;

  const nav = (n: number, total: number, go: (next: number) => void) => (
    <div className="ph-nav">
      <button type="button" aria-label={t("rvPrev")} onClick={() => go(step(n, -1, total))}>‹</button>
      <span>{n + 1} / {total}</span>
      <button type="button" aria-label={t("rvNext")} onClick={() => go(step(n, 1, total))}>›</button>
    </div>
  );

  let body: React.ReactNode = null;
  if (section === "home") {
    body = [...PATH, ...MORE].map((s, i) => (
      <button type="button" key={s} className="ph-opt" lang={code} onClick={() => onSection(s)}>{i < PATH.length ? `${i + 1}. ` : ""}{named(s)}</button>
    ));
  } else if (section === "text" || section === "pages") {
    const groups = pageGroups(draft);
    const group = groups.find((g) => g.n === at.page) ?? groups[0];
    body = section === "pages" && group?.n !== undefined && book ? (
      <div className="ph-card">
        {/* eslint-disable-next-line @next/next/no-img-element -- served behind sign-in, at its own size */}
        <img className="ph-page" src={book.src(group.n)} alt="" />
        <p lang={code}>{say(`pages/${group.n}/title`)}</p>
      </div>
    ) : group?.paragraphs.map((p) => (
      <div className="ph-card" key={p.id}>
        {p.figureId && <FigureImage id={p.figureId} alt={say(`figures/${p.figureId}/alt`)} lang={code} />}
        <p lang={code} className={p.kind === "heading" ? "heading" : undefined}>{p.sentences.map((s) => say(`sentences/${s.id}/${level}`)).join(" ")}</p>
      </div>
    ));
  } else if (section === "mindmap") {
    const nodes = draft.mindmap.nodes;
    const root = nodes.find((n) => n.parentId === null);
    body = root && (
      <>
        <div className="ph-card"><b lang={code}>{say(`mindmap/${root.id}/label`)}</b></div>
        {nodes.filter((n) => n.parentId === root.id).map((b, i) => (
          <div className="ph-card" key={b.id} style={{ "--a": `var(--accent-${(i % 6) + 1})` } as React.CSSProperties}>
            <p className="ph-node" lang={code}><b>{say(`mindmap/${b.id}/label`)}</b></p>
            {nodes.filter((n) => n.parentId === b.id).map((c) => <p className="ph-node child" key={c.id} lang={code}>{say(`mindmap/${c.id}/label`)}</p>)}
          </div>
        ))}
      </>
    );
  } else if (section === "flashcards") {
    const cards = draft.study.flashcards;
    const i = Math.min(at.card, cards.length - 1);
    body = cards[i] && (
      <>
        <button type="button" className="ph-flip" lang={code} onClick={() => setFlipped(flipped === i ? null : i)}>{say(`flashcards/${cards[i].id}/${flipped === i ? "back" : "front"}`)}</button>
        {nav(i, cards.length, (card) => { setFlipped(null); onStep({ card }); })}
      </>
    );
  } else if (section === "quiz") {
    const quiz = draft.study.quiz;
    const i = Math.min(at.question, quiz.length - 1);
    const q = quiz[i];
    const choice = picked?.question === i ? picked.option : "";
    const why = q && choice && choice !== q.correctOptionId ? say(`quiz/${q.id}/options/${choice}/ifChosen`) : "";
    body = q && (
      <>
        <div className="ph-card"><b lang={code}>{say(`quiz/${q.id}/stem`)}</b></div>
        {q.options.map((o) => (
          <button type="button" key={o.id} lang={code} className={`ph-opt${choice === o.id ? (o.id === q.correctOptionId ? " yes" : " no") : ""}`} onClick={() => setPicked({ question: i, option: o.id })}>{say(`quiz/${q.id}/options/${o.id}/text`)}</button>
        ))}
        {why && <div className="ph-card" lang={code}>{why}</div>}
        {nav(i, quiz.length, (question) => { setPicked(null); onStep({ question }); })}
      </>
    );
  } else if (section === "summary") {
    body = (
      <>
        <div className="ph-card"><p lang={code}>{say("summary/text")}</p></div>
        {(draft.study.workedExamples ?? []).map((w) => (
          <div className="ph-card" key={w.id}>
            <b lang={code}>{say(`workedExamples/${w.id}/title`)}</b>
            <ol lang={code}>{w.steps.map((_, n) => <li key={n}>{say(`workedExamples/${w.id}/steps/${n}`)}</li>)}</ol>
          </div>
        ))}
      </>
    );
  } else if (section === "glossary") {
    body = draft.glossary.terms.map((g) => (
      <div className="ph-card" key={g.id}>
        <b lang={code}>{say(`glossary/${g.id}/localized`)}</b> {code !== "en" && <small lang="en">{g.en}</small>}
        <p lang={code}>{say(`glossary/${g.id}/definition`)}</p>
      </div>
    ));
  } else if (section === "lesson") {
    const topic = draft.lesson?.topics[at.topic] ?? draft.lesson?.topics[0];
    body = topic ? topic.lines.map((l) => <p key={l.id} className={`ph-say${l.speaker === "student" ? " me" : ""}`} lang={code}>{say(`lesson/${l.id}/text`)}</p>) : <p>{t("rvNoLesson")}</p>;
  } else {
    body = draft.qa.items.map((q) => (
      <div key={q.id}>
        <p className="ph-say me" lang={code}>{say(`qa/${q.id}/questions/0`)}</p>
        <p className="ph-say" lang={code}>{say(`qa/${q.id}/answer`)}</p>
      </div>
    ));
  }

  return (
    <aside className="rv-phone" aria-label={t("rvPhone", { name: ownName(code) })}>
      <p>{t("rvPhone", { name: ownName(code) })}</p>
      <div className="ph">
        <div className="ph-top" style={coverVars(cover)}>
          <Art name={cover.art} className="ph-art" />
          <small>{className}</small>
          <b lang={code}>{say("title/title") || title}</b>
          {section !== "home" && <small lang={code}>{named(section)}</small>}
        </div>
        <div className="ph-body" tabIndex={0}>{body}</div>
      </div>
    </aside>
  );
}
