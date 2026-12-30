"use client";

import { useEffect, useState, type ReactNode } from "react";
import { t } from "@/i18n";
import { ActionBar } from "@/components/flow/Frame";
import { Art, coverVars, type Cover } from "@/components/flow/Cover";
import { Icon } from "@/components/icons";
import { get } from "@/lib/web/api";
import type { PublishTargets } from "@/lib/types";

export type PublishBody = { changelog: string; alsoTo: string[]; announce: boolean };

/**
 * Publishing: who gets it, the change note and whether students see it as new.
 * `again` is the same pack sent to more classes after it was published.
 */
export function PublishStep({ base, className, again, first, busy, cover, onPublish, aside, back }: {
  base: string; className: string; again?: boolean; /** Never published: there is no change to describe yet. */ first?: boolean; busy: boolean; cover: Cover; onPublish: (body: PublishBody) => void;
  /** The chapter as it will arrive, beside the choices. */
  aside?: ReactNode;
  back?: ReactNode;
}) {
  const [targets, setTargets] = useState<PublishTargets | null>(null);
  const [changelog, setChangelog] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [announce, setAnnounce] = useState(true);

  useEffect(() => {
    get<PublishTargets>(`${base}/publish`).then((list) => {
      setTargets(list);
      // Classes that have it from here get the new version unless the teacher unticks them.
      setPicked(new Set(again ? [] : list.targets.filter((x) => x.linked && !x.blocked).map((x) => x.classCode)));
    }).catch(() => setTargets(null));
  }, [base, again]);

  const others = (targets?.targets ?? []).filter((x) => !again || !x.linked);
  if (again && !others.some((x) => !x.blocked)) return null;
  const chosen = others.filter((x) => picked.has(x.classCode));
  const students = chosen.reduce((n, x) => n + x.students, again ? 0 : targets?.students ?? 0);
  const toggle = (code: string) => setPicked((p) => {
    const next = new Set(p);
    if (!next.delete(code)) next.add(code);
    return next;
  });
  const classes = chosen.length + (again ? 0 : 1);
  const button = (
    <button type="button" className={`primary${again ? "" : " fl-big fl-shine"}`} disabled={busy || (again && !chosen.length)}
      onClick={() => onPublish({ changelog, alsoTo: chosen.map((x) => x.classCode), announce })}>
      <Icon name="upload" size={18} /> {students ? t("publishToN", { n: students }) : t("publishButton")}
    </button>
  );
  const card = (key: string, name: string, n: number, on: boolean, input: ReactNode, blocked?: ReactNode) => (
    <label key={key} className={`fl-class${on ? " on" : ""}`}>
      {input}
      <span className="band" aria-hidden="true"><Art name={cover.art} /><i><Icon name="tick" size={14} /></i></span>
      <b>{name}</b>
      <em><Icon name="people" size={15} /> {t("flStudentsN", { n })}</em>
      {blocked}
    </label>
  );
  const choices = (others.length > 0 || !again) && (
    <fieldset className="publish-to fl-classes">
      <legend>{again ? t("publishMore") : t("publishTo")}</legend>
      <div>
        {!again && targets && card("own", className, targets.students, true, <input type="checkbox" checked disabled />)}
        {others.map((x) => card(x.classCode, x.name, x.students, picked.has(x.classCode),
          <input type="checkbox" disabled={!!x.blocked} checked={picked.has(x.classCode)} onChange={() => toggle(x.classCode)} />,
          x.blocked && <small className="muted">{t(x.blocked === "own_chapter" ? "publishBlockedOwn" : "publishBlockedPlace")}</small>))}
      </div>
    </fieldset>
  );
  const tell = (
    <label className="fl-switch">
      <input type="checkbox" checked={announce} onChange={(e) => setAnnounce(e.target.checked)} />
      <i aria-hidden="true" />
      <span>{t("publishAnnounce")}</span>
    </label>
  );
  const emails = <p className="muted publish-email"><Icon name="chat" size={15} /> {t("publishEmails")}</p>;

  if (again) {
    return (
      <div className="fl-card publish-step again" style={coverVars(cover)}>
        {choices}
        {tell}
        {emails}
        <div className="row">{button}</div>
      </div>
    );
  }
  return (
    <>
      <div className="fl-flow fl-split publish-step" style={coverVars(cover)}>
        <div className="fl-stack">
          <section className="fl-card">{choices}</section>
          <section className="fl-card">
            <h3>{t(first ? "publishTell" : "flTellStudents")}</h3>
            {tell}
            {emails}
            <label className="fl-field" htmlFor="cl">{t(first ? "publishNote" : "changelog")}
              <textarea id="cl" value={changelog} placeholder={t(first ? "publishNoteExample" : "flChangeExample")} onChange={(e) => setChangelog(e.target.value)} />
            </label>
          </section>
        </div>
        {aside}
      </div>
      <ActionBar back={back} next={button}>{classes === 1 ? t("flOneClass") : t("flClassesN", { n: classes })}</ActionBar>
    </>
  );
}

/** "21 of 32 students have it", with a bar. */
export function Delivery({ have, students }: { have: number; students: number }) {
  return (
    <div className="delivery">
      <span className="meter" aria-hidden="true"><span className={students && have >= students ? "done" : ""} style={{ width: `${students ? (have / students) * 100 : 0}%` }} /></span>
      <small>{t("haveOfStudents", { have, students })}</small>
    </div>
  );
}
