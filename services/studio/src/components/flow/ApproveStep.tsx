"use client";

/** The sign-off: what is left to fix, and each language the chapter will reach students in. */
import type { CSSProperties, ReactNode } from "react";
import { Art, coverVars, type Cover } from "@/components/flow/Cover";
import { ActionBar } from "@/components/flow/Frame";
import { Icon } from "@/components/icons";
import { t } from "@/i18n";
import { plainText } from "@/lib/web/markers";
import type { triageQueue } from "@/lib/web/review";
import { shortId } from "@/lib/web/labels";

export type LanguageCard = {
  code: string;
  /** The language in its own letters. */
  name: string;
  note: string;
  sample: string;
  approved: boolean;
  /** Why it cannot be approved from here (text still to make, say). */
  blocked?: string;
  onRead: () => void;
  onApprove?: () => void;
};

export function ApproveStep({ cover, open, queue, ticks, languages, approvedBy, name, canApprove, busy, onFix, onApprove, onNext, back }: {
  cover: Cover;
  /** Open notes that stop the approval. */
  open: number;
  queue: ReturnType<typeof triageQueue>;
  ticks: [string, boolean][];
  languages: LanguageCard[];
  /** Set once the chapter is approved. */
  approvedBy?: string;
  name: string;
  canApprove: boolean;
  busy: boolean;
  onFix: (paragraphId: string, sentenceId?: string) => void;
  onApprove: () => void;
  onNext: () => void;
  back: ReactNode;
}) {
  const fixes = queue.filter((q) => q.blocking);
  const ready = languages.filter((l) => l.approved).length;
  const approved = approvedBy !== undefined;
  return (
    <>
      <div className="fl-flow" style={coverVars(cover)}>
        <section className={`fl-ready ${open && !approved ? "blocked" : "clear"}`}>
          <div className="fl-ring" style={{ "--p": languages.length ? (ready / languages.length) * 100 : 0 } as CSSProperties}>
            <span><b>{ready}</b>/{languages.length}</span>
          </div>
          <div>
            <h2>{approved ? t("approvedTitle", { name: approvedBy }) : open ? (open === 1 ? t("flFixOne") : t("flFixN", { n: open })) : t("flReadyApprove")}</h2>
            <p>{t("approveHelp")}</p>
            <ul className="fl-ticks">
              {ticks.map(([label, ok]) => (
                <li key={label} className={ok ? "ok" : undefined}><Icon name={ok ? "tick" : "clock"} size={15} />{label}<span className="sr-only">: {ok ? t("checkDone") : t("checkTodo")}</span></li>
              ))}
            </ul>
          </div>
          <Art name={cover.art} className="fl-float" />
        </section>

        {!approved && fixes.length > 0 && (
          <>
            <h2 className="fl-h">{t("flFixFirst")}</h2>
            <ul className="fl-fixes">
              {fixes.map((q) => (
                <li key={q.key}>
                  <button type="button" onClick={() => onFix(q.paragraphId, q.sentenceId)}>
                    <span className="n">{shortId(q.sentenceId ?? q.paragraphId)}</span>
                    <span>{shortId(q.messages.join(" · "))}</span>
                    <Icon name="arrow" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="fl-h">{t("flLanguages")}</h2>
        <p className="muted">{t("flLanguagesHelp")}</p>
        <div className="fl-approvals">
          {languages.map((l) => (
            <article key={l.code} className={l.approved ? "ok" : undefined}>
              <header><b lang={l.code}>{l.name}</b><small>{l.note}</small></header>
              <p lang={l.code}>{plainText(l.sample)}</p>
              <footer>
                <button type="button" className="fl-quiet" onClick={l.onRead}><Icon name="eye" size={16} />{t("flReadIt")}<span className="sr-only"> {l.note}</span></button>
                {l.approved ? <span className="fl-stamp"><Icon name="tick" size={14} />{t("flApproved")}</span>
                  : l.onApprove ? <button type="button" className="fl-soft" disabled={busy || !!l.blocked} title={l.blocked} onClick={l.onApprove}><Icon name="check" size={16} />{t("approveButton")}<span className="sr-only"> {l.note}</span></button>
                  : <span className="chip">{l.blocked ?? t("flWithChapter")}</span>}
              </footer>
            </article>
          ))}
        </div>
      </div>

      <ActionBar back={back} next={approved
        ? <button type="button" className="primary fl-big fl-shine" onClick={onNext}>{t("flGoBuild")} <Icon name="arrow" size={18} /></button>
        : <button type="button" className={`primary fl-big${open ? "" : " fl-shine"}`} disabled={busy || !canApprove || open > 0} onClick={onApprove}>
            <Icon name="check" size={18} />{open === 0 ? t("approveButton") : open === 1 ? t("flFixOneShort") : t("flFixNShort", { n: open })}
          </button>}>
        {approved ? null : t("approveAs", { name })}
      </ActionBar>
    </>
  );
}
