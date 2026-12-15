"use client";

import { Icon } from "@/components/icons";
import { t, type Key } from "@/i18n";
import { plainText } from "@/lib/web/markers";
import type { Paragraph } from "@/lib/types";
import { shortId } from "@/lib/web/labels";

/** The seven steps from file to published lesson, in one row. `current` past the last step means all are done. */
export function ChapterSteps({ steps, current, percent }: { steps: readonly Key[]; current: number; percent?: number }) {
  return (
    <ol className="ch-steps" aria-label={t("workflow")}>
      {steps.map((s, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={s} className={done ? "done" : now ? (percent === undefined ? "now" : "now working") : undefined} aria-current={now ? "step" : undefined}>
            <span className="ch-dot" aria-hidden="true">{done ? <Icon name="tick" size={18} /> : now ? <Icon name="play" size={14} /> : i + 1}</span>
            <span className="ch-step-text">
              <span>{t(s)}</span>
              {now && <small>{percent === undefined ? t("stepCurrent") : `${percent}%`}</small>}
              {done && <span className="sr-only">: {t("checkDone")}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const KIND: Record<Paragraph["kind"], Key> = { heading: "kind_heading", text: "kind_text", list_item: "kind_list_item", equation: "kind_equation", figure: "kind_figure" };
export const kindLabel = (kind: Paragraph["kind"]) => t(KIND[kind]);

/** Every paragraph with its first words, so it can be found by what it says. */
export function Outline({ paragraphs, counts, target, onJump }: { paragraphs: Paragraph[]; counts: Map<string, number>; target?: string; onJump: (id: string) => void }) {
  return (
    <ul className="ch-outline">
      {paragraphs.map((p) => (
        <li key={p.id}>
          <button aria-current={target === p.id} onClick={() => onJump(p.id)}>
            <span className="ch-outline-id">{shortId(p.id)}</span>
            <span className="ch-outline-kind">{kindLabel(p.kind)}</span>
            <span className="ch-outline-words" lang="en">{plainText(p.sentences[0]?.source ?? "")}</span>
            {counts.get(p.id) ? <span className="chip warn">⚑ {counts.get(p.id)}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

export type CheckItem = { key: string; ok: boolean; label: string; detail?: string; optional?: boolean; working?: boolean };

/** Publish checklist (plan 5.2): what is done and what still blocks publishing, in plain words. */
export function PublishChecklist({ items }: { items: CheckItem[] }) {
  const done = items.filter((i) => i.ok).length;
  const percent = Math.round((done / items.length) * 100);
  return (
    <section className="ch-card ch-checklist" aria-labelledby="cl-h">
      <div className="ch-card-head">
        <h3 id="cl-h">{t("checklistTitle")}</h3>
        <span className="muted">{t("checklistDone", { done, total: items.length })}</span>
      </div>
      <div className="ch-check-body">
        <ul>
          {items.map((i) => (
            <li key={i.key} className={i.ok ? "ok" : i.working ? "working" : i.optional ? "optional" : "todo"}>
              <span aria-hidden="true" className="mark">{i.ok ? <Icon name="tick" size={11} /> : null}</span>
              <span>
                {i.label}
                {i.detail && <span className="muted"> ({i.detail})</span>}
                {i.optional && <span className="muted"> ({t("checkOptional")})</span>}
                <span className="sr-only">: {i.ok ? t("checkDone") : t("checkTodo")}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="ch-ring" aria-hidden="true" style={{ background: `conic-gradient(var(--primary) ${percent}%, var(--border) 0)` }}>
          <span>{percent}%</span>
        </div>
      </div>
    </section>
  );
}

export type Output = { id: string; label: string; state?: { text: string; cls: string } };

/** What the AI made from the chapter and how far each piece is. Choosing one opens it in the middle. */
export function OutputState({ outputs, active, onOpen }: { outputs: Output[]; active: string; onOpen: (id: string) => void }) {
  return (
    <section className="ch-card" aria-labelledby="os-h">
      <h3 id="os-h">{t("outputState")}</h3>
      <ul className="ch-outputs">
        {outputs.map((o) => (
          <li key={o.id}>
            <button aria-pressed={active === o.id} onClick={() => onOpen(o.id)}>
              {o.label}
              {o.state && <span className={`chip ${o.state.cls}`}>{o.state.text}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
