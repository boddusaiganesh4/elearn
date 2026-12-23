"use client";

import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { Field } from "@/components/common";
import { Icon } from "@/components/icons";
import { get } from "@/lib/web/api";
import type { PublishTargets } from "@/lib/types";

export type PublishBody = { changelog: string; alsoTo: string[]; announce: boolean };

/**
 * Publishing: the change note, the other classes it goes to, and whether students see it as new.
 * `again` is the same pack sent to more classes after it was published.
 */
export function PublishStep({ base, className, again, busy, onPublish }: { base: string; className: string; again?: boolean; busy: boolean; onPublish: (body: PublishBody) => void }) {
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

  return (
    <div className="stack publish-step">
      {!again && <Field id="cl" label={t("changelog")}><textarea id="cl" value={changelog} onChange={(e) => setChangelog(e.target.value)} /></Field>}
      {others.length > 0 && (
        <fieldset className="publish-to">
          <legend><strong>{again ? t("publishMore") : t("publishTo")}</strong></legend>
          {!again && <label className="check"><input type="checkbox" checked disabled /> {t("publishClassLine", { name: className, n: targets!.students })}</label>}
          {others.map((x) => (
            <label key={x.classCode} className="check">
              <input type="checkbox" disabled={!!x.blocked} checked={picked.has(x.classCode)} onChange={() => toggle(x.classCode)} />{" "}
              {t("publishClassLine", { name: x.name, n: x.students })}
              {x.blocked && <small className="muted"> {t(x.blocked === "own_chapter" ? "publishBlockedOwn" : "publishBlockedPlace")}</small>}
            </label>
          ))}
        </fieldset>
      )}
      <label className="check"><input type="checkbox" checked={announce} onChange={(e) => setAnnounce(e.target.checked)} /> {t("publishAnnounce")}</label>
      <button type="button" className="primary ch-main" disabled={busy || (again && !chosen.length)}
        onClick={() => onPublish({ changelog, alsoTo: chosen.map((x) => x.classCode), announce })}>
        <Icon name="upload" size={18} /> {students ? t("publishToN", { n: students }) : t("publishButton")}
      </button>
    </div>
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
