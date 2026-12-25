import type { MutableRefObject } from "react";
import { t } from "../i18n";
import type { PathState, Step, StepId } from "../lib/path";
import { Icon } from "./Icon";

const ICON: Record<StepId, string> = { read: "chapter", map: "mindmap", cards: "flashcards", quiz: "quiz" };

function detail(step: Step, state: PathState): string {
  const left = state.resume?.id === step.id ? state.resume : undefined;
  if (left) return t(step.id === "cards" ? "step.card_at" : "step.question_at", { n: left.at + 1, total: left.total });
  if (step.id === "read") return t(step.pages ? "step.pages_sub" : "step.read_sub", { n: step.count, total: step.total });
  if (step.id === "map") return t(step.done ? "step.map_done" : "step.map_todo");
  if (step.id === "cards") return t("step.cards_sub", { n: step.count, total: step.total });
  return step.done ? t("step.quiz_done", { n: step.count, total: step.total }) : t("step.quiz_sub", { total: step.total });
}

/** The four steps as a path: done, next, and the rest. Every step can be opened at any time. */
export function ChapterPath({ state, onOpen, refs }: { state: PathState; onOpen: (id: StepId) => void; refs?: MutableRefObject<Record<string, HTMLButtonElement | null>> }) {
  return (
    <ol className="path">
      {state.steps.map((step) => (
        <li key={step.id}>
          <button type="button" className={`step${step.done ? " done" : state.next === step.id ? " now" : ""}`} ref={(el) => { if (refs) refs.current[step.id] = el; }} onClick={() => onOpen(step.id)}>
            <span className="step-dot" aria-hidden="true"><Icon name={step.done ? "check" : ICON[step.id]} /></span>
            <span className="grow">
              <b>{t(`step.${step.id}`)}</b>
              <small>{detail(step, state)}</small>
              {step.done && <span className="sr-only">{t("step.done")}</span>}
            </span>
            {state.next === step.id ? <span className="badge info">{t("learn.next")}</span> : <Icon name="chevron-right" size={20} />}
          </button>
        </li>
      ))}
    </ol>
  );
}
