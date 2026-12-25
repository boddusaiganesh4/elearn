"use client";

import { useContext, useEffect, useState } from "react";
import { t, type Key } from "@/i18n";
import { ErrorAlert } from "@/components/common";
import { Icon, type IconName } from "@/components/icons";
import { LessonFace, SPEAKER_COLOUR } from "@/components/LessonFace";
import { useBook } from "@/components/PageViewer";
import { JumpContext } from "@/components/ParagraphPicker";
import { ListDetail, Toolbar, useSelected } from "@/components/tabs/kit";
import { everyLine, lessonReady, nextLineId, openItems, secondsOf } from "@/lib/lesson";
import type { Draft, LessonKind, LessonLine, LessonSpeaker, LessonTopic } from "@/lib/types";
import { shortId } from "@/lib/web/labels";
import { clipKey, useLinePlayer } from "@/lib/web/speech";

/** Where the AI is while it makes the lesson: topic 0 while it plans, then the part it is writing. */
export type LessonProgress = { topic: number; total: number; title: string };

const KINDS: Partial<Record<LessonKind, [Key, string]>> = {
  example: ["lsKindExample", ""], wrong_idea: ["lsKindWrong", "warn"], question: ["lsKindQuestion", "sel"], picture: ["lsKindPicture", ""], recap: ["lsKindRecap", ""],
};
const PAUSES = [3, 4, 6, 8, 10];
const SPEAKERS: LessonSpeaker[] = ["teacher", "student"];
type Part = "lines" | "again";
type Removed = { topicId: string; part: Part; after: string | null; line: LessonLine };

const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;

/** The audio lesson: Priya Menon and Ravi talk the chapter through. The teacher reads, hears and changes every line, and approves it apart from the chapter. */
export function LessonEditor({ draft, update, readOnly, basePath, progress, onMake, onWrite, onApprove }: {
  draft: Draft; update: (fn: (d: Draft) => void) => void; readOnly: boolean; basePath: string; progress: LessonProgress | null;
  onMake: () => Promise<void>; onWrite: (topicIds: string[]) => Promise<void>; onApprove: () => Promise<void>;
}) {
  const [error, setError] = useState<unknown>(null);
  const attempt = async (fn: () => Promise<void>) => {
    setError(null);
    try { await fn(); } catch (e) { setError(e); }
  };
  if (progress) return <Making {...progress} />;
  if (!draft.lesson) return <><ErrorAlert error={error} /><Start ready={lessonReady(draft)} readOnly={readOnly} onMake={() => void attempt(onMake)} /></>;
  return (
    <>
      <ErrorAlert error={error} />
      <Review draft={draft} update={update} readOnly={readOnly} basePath={basePath} onError={setError}
        onWrite={(ids) => void attempt(() => onWrite(ids))} onApprove={() => attempt(onApprove)} />
    </>
  );
}

const Pair = ({ busy }: { busy?: boolean }) => <div className={busy ? "ls-pair busy" : "ls-pair"}><LessonFace who="teacher" /><LessonFace who="student" /></div>;

function Start({ ready, readOnly, onMake }: { ready: boolean; readOnly: boolean; onMake: () => void }) {
  return (
    <div className="ls-empty">
      <Pair />
      <h3>{t("lsStartTitle")}</h3>
      <p>{t("lsStartText")}</p>
      <ol className="ls-steps">
        <li><b>{t("lsStep1")}</b><span>{t("lsStep1Help")}</span></li>
        <li><b>{t("lsStep2")}</b><span>{t("lsStep2Help")}</span></li>
        <li><b>{t("lsStep3")}</b><span>{t("lsStep3Help")}</span></li>
      </ol>
      <button type="button" className="primary" disabled={readOnly || !ready} onClick={onMake}><Icon name="sparkle" size={18} /> {t("lsMake")}</button>
      {!ready && <p className="notice" role="note">{t("lsEnglishFirst")}</p>}
      <p className="muted fine">{t("lsOptional")}</p>
    </div>
  );
}

function Making({ topic, total, title }: LessonProgress) {
  const stages: [IconName, Key, "done" | "now" | ""][] = [
    ["list", "lsStagePlan", topic ? "done" : "now"], ["chat", "lsStageWrite", topic ? "now" : ""], ["shield", "lsStageCheck", topic ? "now" : ""],
  ];
  return (
    <div className="ls-empty">
      <Pair busy />
      <h3>{t("lsMaking")}</h3>
      <p role="status">{topic ? t("lsMakingPart", { n: topic, total, title }) : t("lsPlanning")}</p>
      <div className="progress" role="progressbar" aria-label={t("lsMaking")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((topic / (total + 1)) * 100)}>
        <span style={{ width: `${Math.max(4, (topic / (total + 1)) * 100)}%` }} />
      </div>
      <ul className="ls-stages">{stages.map(([icon, label, state]) => <li key={label} className={state}><Icon name={state === "done" ? "tick" : icon} size={18} /> {t(label)}</li>)}</ul>
      <p className="muted fine">{t("lsKeepOpen")}</p>
    </div>
  );
}

function Review({ draft, update, readOnly, basePath, onError, onWrite, onApprove }: {
  draft: Draft; update: (fn: (d: Draft) => void) => void; readOnly: boolean; basePath: string;
  onError: (e: unknown) => void; onWrite: (topicIds: string[]) => void; onApprove: () => Promise<void>;
}) {
  const lesson = draft.lesson!;
  const player = useLinePlayer(`${basePath}/draft/lesson/speech`, onError);
  const [changing, setChanging] = useState(false);
  const [approving, setApproving] = useState(false);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [removed, setRemoved] = useState<Removed[]>([]);
  // What each line said when the tab was opened, to show which ones were changed since.
  const [first] = useState(() => new Map(lesson.topics.flatMap((x) => everyLine(x).map((l) => [l.id, clipKey(l)] as const))));
  const [selected, select] = useSelected(lesson.topics.map((x) => x.id));

  const approved = !!lesson.approvedBy && !openItems(lesson).length;
  const locked = readOnly || (approved && !changing);
  const open = openItems(lesson);
  const unwritten = lesson.topics.filter((x) => !x.lines.length);
  const toCheck = (id: string) => open.filter((o) => o.topicId === id).length;
  const isChanged = (l: LessonLine) => first.get(l.id) !== clipKey(l) && !(first.has(l.id) === false && !l.text.trim());
  const waiting = lesson.topics.flatMap(everyLine).filter((l) => isChanged(l) && !player.heard.has(clipKey(l))).length;
  const topic = lesson.topics.find((x) => x.id === selected)!;
  const numbers = lesson.topics.filter((x) => x.kind === "topic").map((x) => x.id);

  const nowId = player.now?.many && !player.now.loading ? player.now.id : null;
  useEffect(() => {
    if (nowId) document.getElementById(`ls-${nowId}`)?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [nowId]);

  const edit = (fn: (x: LessonTopic) => void) => update((d) => { const x = d.lesson?.topics.find((y) => y.id === topic.id); if (x) fn(x); });
  const editLine = (part: Part, id: string, fn: (l: LessonLine) => void) => edit((x) => { const l = x[part].find((y) => y.id === id); if (l) fn(l); });
  const hear = (l: LessonLine) => (player.now?.id === l.id ? player.stop() : l.text.trim() ? void player.play([l]) : undefined);

  const actions: LineActions = {
    text: (part, l, text) => { if (player.now) player.stop(); editLine(part, l.id, (x) => { x.text = text; }); },
    speaker: (part, l, speaker) => editLine(part, l.id, (x) => { x.speaker = speaker; }),
    pause: (part, l, s) => editLine(part, l.id, (x) => { x.pauseAfterMs = s * 1000; }),
    accept: (part, l) => editLine(part, l.id, (x) => { if (x.check) x.check.accepted = true; }),
    hear,
    again: (part, l) => {
      if (!l.text.trim()) return;
      const take = Math.min(99, (l.take ?? 1) + 1);
      editLine(part, l.id, (x) => { x.take = take; });
      void player.play([{ ...l, take }]);
    },
    below: (part, l) => {
      const id = nextLineId(topic, part);
      if (!id) return;
      player.stop();
      setFresh((s) => new Set(s).add(id));
      edit((x) => { x[part].splice(x[part].findIndex((y) => y.id === l.id) + 1, 0, { id, speaker: l.speaker === "teacher" ? "student" : "teacher", kind: "explain", text: "", paragraphIds: [] }); });
      setTimeout(() => document.querySelector<HTMLTextAreaElement>(`[id="ls-${id}"] textarea`)?.focus(), 50);
    },
    remove: (part, l) => {
      player.stop();
      const at = topic[part].findIndex((y) => y.id === l.id);
      setRemoved((r) => [...r, { topicId: topic.id, part, after: topic[part][at - 1]?.id ?? null, line: l }]);
      edit((x) => { x[part] = x[part].filter((y) => y.id !== l.id); });
    },
  };
  const undo = (r: Removed) => {
    setRemoved((all) => all.filter((x) => x !== r));
    edit((x) => {
      const id = x[r.part].some((y) => y.id === r.line.id) ? nextLineId(x, r.part) : r.line.id;
      if (id) x[r.part].splice(r.after ? x[r.part].findIndex((y) => y.id === r.after) + 1 : 0, 0, { ...r.line, id });
    });
  };
  const addMissing = (i: number) => edit((x) => {
    const m = x.missing?.[i];
    const id = nextLineId(x, "lines");
    if (!m || !id) return;
    // The last line leads into the next part, so the idea goes in before it.
    const at = x.lines.at(-1)?.kind === "bridge" ? x.lines.length - 1 : x.lines.length;
    x.lines.splice(at, 0, { id, ...m.line });
    x.missing!.splice(i, 1);
  });
  const approve = async () => { player.stop(); setApproving(true); try { await onApprove(); setChanging(false); setRemoved([]); } finally { setApproving(false); } };

  const lines = (part: Part) => {
    const gone = removed.filter((r) => r.topicId === topic.id && r.part === part);
    // A removed line whose neighbour was removed too is shown at the top, so it can always be brought back.
    const place = (r: Removed) => (r.after && topic[part].some((l) => l.id === r.after) ? r.after : null);
    const undoRow = (r: Removed) => <li key={`gone-${r.line.id}`} className="ls-gone"><span>{t("lsLineRemoved")}</span><button type="button" className="small" onClick={() => undo(r)}>{t("lsUndo")}</button></li>;
    return (
      <ol className="ls-lines">
        {!locked && gone.filter((r) => place(r) === null).map(undoRow)}
        {topic[part].flatMap((l) => [
          <Line key={l.id} line={l} part={part} draft={draft} locked={locked} fresh={fresh.has(l.id)} act={actions}
            playing={player.now?.id === l.id ? (player.now.loading ? "loading" : "on") : null}
            state={isChanged(l) ? (player.heard.has(clipKey(l)) ? "recorded" : "changed") : null} />,
          ...(locked ? [] : gone.filter((r) => place(r) === l.id).map(undoRow)),
        ])}
      </ol>
    );
  };

  return (
    <div className="tb ls">
      <Toolbar summary={t("lsSummary", { min: Math.max(1, Math.round(lesson.topics.reduce((s, x) => s + secondsOf(x.lines), 0) / 60)), n: lesson.topics.length })}>
        {approved && !changing ? (
          <>
            <span className="chip ok">✓ {t("lsApproved")}</span>
            {!readOnly && <button type="button" className="small" onClick={() => setChanging(true)}><Icon name="pen" size={16} /> {t("lsChange")}</button>}
          </>
        ) : !readOnly && (
          <button type="button" className="primary small" disabled={open.length > 0 || approving} onClick={() => void approve()}><Icon name="check" size={16} /> {approving ? t("working") : t("lsApprove")}</button>
        )}
      </Toolbar>
      {approved && !changing ? <p className="notice ok" role="status"><span>{t("lsApprovedBy", { name: lesson.approvedBy! })}</span></p> : (
        <ul className="ls-checks">
          {open.length === 0 && <li title={t("lsMatchesHelp")}><Icon name="tick" size={14} /> {t("lsMatches")}</li>}
          {open.length > 0 && <li className="warn"><Icon name="alert" size={14} /> {t("lsToCheck", { n: open.length })}</li>}
          {waiting > 0 && <li className="warn"><Icon name="refresh" size={14} /> {t("lsChangedN", { n: waiting })}</li>}
        </ul>
      )}
      {unwritten.length > 0 && !readOnly && (
        <p className="notice" role="note"><span>{t("lsUnwritten", { n: unwritten.length })}</span>
          <button type="button" className="small" onClick={() => onWrite(unwritten.map((x) => x.id))}>{t("lsWriteRest")}</button></p>
      )}
      <ListDetail label={t("lsParts")} noun={t("lsPart")} selected={selected} onSelect={(id) => { player.stop(); select(id); }}
        entries={lesson.topics.map((x) => ({
          id: x.id, title: x.title, n: x.kind === "intro" ? "★" : x.kind === "closing" ? "?" : numbers.indexOf(x.id) + 1,
          sub: t("lsPartSub", { n: everyLine(x).length, time: clock(secondsOf(x.lines)) }),
          mark: toCheck(x.id)
            ? <span className="chip warn"><span aria-hidden="true">{toCheck(x.id)}</span><span className="sr-only">{t("lsToCheck", { n: toCheck(x.id) })}</span></span>
            : <span className="ld-mark ok"><Icon name="tick" size={14} /><span className="sr-only">{t("lsNothingToCheck")}</span></span>,
        }))}>
        <article className="ld-card">
          <header className="ld-head">
            <h3>{topic.title}</h3>
            {topic.lines.length > 0 && (
              <span className="ld-actions">
                <button type="button" onClick={() => (player.now?.many ? player.stop() : void player.play(topic.lines.filter((l) => l.text.trim())))}>
                  <Icon name={player.now?.many ? "pause" : "play"} size={16} /> <span>{t(player.now?.many ? "lsStop" : "lsHearPart")}</span>
                </button>
              </span>
            )}
          </header>
          {topic.stale && (
            <p className="notice" role="note"><span>{t("lsStale")}</span>
              {!readOnly && <><button type="button" className="small" onClick={() => { player.stop(); onWrite([topic.id]); }}>{t("lsWriteAgain")}</button>
                <button type="button" className="small" onClick={() => edit((x) => { delete x.stale; })}>{t("lsStillFits")}</button></>}</p>
          )}
          {(topic.missing ?? []).map((m, i) => (
            <p className="notice" role="note" key={`${i}-${m.idea}`}><span>{t("lsMissing", { idea: m.idea })}</span>
              {!locked && <><button type="button" className="small" onClick={() => addMissing(i)}>{t("lsAddIt")}</button>
                <button type="button" className="small" onClick={() => edit((x) => { x.missing?.splice(i, 1); })}>{t("lsLeaveOut")}</button></>}</p>
          ))}
          {lines("lines")}
          {(topic.again.length > 0 || removed.some((r) => r.topicId === topic.id && r.part === "again")) && (
            <div className="ls-again">
              <h4>{t("lsAgainTitle")}</h4>
              <p className="muted fine">{t("lsAgainHelp")}</p>
              {lines("again")}
            </div>
          )}
        </article>
      </ListDetail>
    </div>
  );
}

type LineActions = {
  text: (part: Part, l: LessonLine, text: string) => void;
  speaker: (part: Part, l: LessonLine, s: LessonSpeaker) => void;
  pause: (part: Part, l: LessonLine, seconds: number) => void;
  accept: (part: Part, l: LessonLine) => void;
  hear: (l: LessonLine) => void;
  again: (part: Part, l: LessonLine) => void;
  below: (part: Part, l: LessonLine) => void;
  remove: (part: Part, l: LessonLine) => void;
};

function Line({ line, part, draft, locked, fresh, playing, state, act }: {
  line: LessonLine; part: Part; draft: Draft; locked: boolean; fresh: boolean; playing: "loading" | "on" | null; state: "changed" | "recorded" | null; act: LineActions;
}) {
  const name = draft.lesson!.speakers[line.speaker];
  const kind = KINDS[line.kind];
  const seconds = Math.round((line.pauseAfterMs ?? 0) / 1000);
  const said = line.text.trim().slice(0, 40);
  const button = (icon: IconName, label: string, on: () => void, off = false) => (
    <button type="button" className="icon-btn" aria-label={`${label}${said ? `: ${said}` : ""}`} title={label} disabled={off} onClick={on}><Icon name={icon} size={18} /></button>
  );
  return (
    <li id={`ls-${line.id}`} className={`ls-line${playing === "on" ? " on" : ""}${playing === "loading" ? " busy" : ""}`} style={{ "--who": SPEAKER_COLOUR[line.speaker] } as React.CSSProperties}>
      <LessonFace who={line.speaker} />
      <div className="ls-body">
        <div className="ls-meta">
          {fresh && !locked ? (
            <select aria-label={t("lsWho")} value={line.speaker} onChange={(e) => act.speaker(part, line, e.target.value as LessonSpeaker)}>
              {SPEAKERS.map((s) => <option key={s} value={s}>{draft.lesson!.speakers[s]}</option>)}
            </select>
          ) : <b>{name}</b>}
          {kind && <span className={`chip ${kind[1]}`}>{t(kind[0])}</span>}
          <Sources draft={draft} ids={line.paragraphIds} />
          {state && <span className={state === "recorded" ? "chip ok" : "chip warn"}>{state === "recorded" ? `✓ ${t("lsRecordedAgain")}` : t("lsChanged")}</span>}
        </div>
        <textarea lang="en" maxLength={600} rows={Math.max(1, Math.ceil(line.text.length / 70))} aria-label={t("lsSays", { name })} readOnly={locked} value={line.text} onChange={(e) => act.text(part, line, e.target.value)} />
        {seconds > 0 && (
          <label className="ls-pause">{t("lsThenWait")}{" "}
            <select value={seconds} disabled={locked} onChange={(e) => act.pause(part, line, Number(e.target.value))}>
              {[...new Set([...PAUSES, seconds])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>{" "}{t("lsThenWaitEnd")}</label>
        )}
        {line.check && !line.check.accepted && (
          <p className="notice" role="note"><span>{line.check.message}</span>
            {!locked && <button type="button" className="small" onClick={() => act.accept(part, line)}>{t("lsLooksRight")}</button>}</p>
        )}
      </div>
      <div className="ls-tools">
        {button(playing ? "pause" : "play", t(playing ? "lsStop" : "lsHear"), () => act.hear(line), !line.text.trim())}
        {!locked && button("refresh", t("lsRecordAgain"), () => act.again(part, line), !line.text.trim())}
        {!locked && button("plus", t("lsAddBelow"), () => act.below(part, line))}
        {!locked && button("trash", t("lsRemove"), () => act.remove(part, line))}
      </div>
    </li>
  );
}

/** Where a line comes from: the textbook pages, which open beside the text, or the paragraphs of a chapter without pages. */
function Sources({ draft, ids }: { draft: Draft; ids: string[] }) {
  const book = useBook();
  const jump = useContext(JumpContext);
  if (book) {
    const pages = [...new Set(ids.map((id) => draft.content.paragraphs.find((p) => p.id === id)?.page))];
    const known = pages.flatMap((n) => book.pages.find((p) => p.n === n) ?? []);
    if (known.length) return <>{known.map((p) => <button type="button" className="src-chip" key={p.n} aria-label={t("lsOpenPage", { p: p.label })} onClick={() => book.open(p.n)}>{t("pageN", { p: p.label })}</button>)}</>;
  }
  return <>{ids.map((id) => <button type="button" className="src-chip" key={id} aria-label={t("sourceShow", { id: shortId(id) })} onClick={() => jump?.(id)}>{shortId(id)}</button>)}</>;
}
