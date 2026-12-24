"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { t } from "@/i18n";
import { Field } from "@/components/common";
import { Modal } from "@/components/ui";
import { LANGUAGES } from "@/lib/languages";
import { sectionKey } from "@/lib/sections";
import { messageOf, post } from "@/lib/web/api";
import { COMMON_SUBJECTS, groupHref, subjectClassName, type ClassGroup } from "@/lib/web/groups";
import { classRoleOf, useMe } from "@/lib/web/me";
import { copyStudents, membersOf, mergeStudents } from "@/lib/web/roster";
import type { ClassView } from "@/lib/types";

/**
 * A class is a grade and section with its subjects. Each chosen subject is made as one class on the server. If the grade
 * and section already exist, their students are put into the new subjects too.
 */
export function NewClassDialog({ groups, onClose, onMade }: { groups: ClassGroup[]; onClose: () => void; onMade: () => void }) {
  const router = useRouter();
  const me = useMe();
  const [form, setForm] = useState({ grade: "6", section: "", name: "", language: "hi", other: "" });
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const grade = Number(form.grade);
  const section = form.section.trim();
  const existing = section ? groups.find((g) => g.key === sectionKey({ classCode: "", grade, section })) : undefined;
  const has = (subject: string) => !!existing?.subjects.some((c) => c.subject.toLowerCase() === subject.trim().toLowerCase());
  const subjects = [...chosen, form.other.trim()].filter((s, i, all) => s && !has(s) && all.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === i);
  const tooMany = !section && subjects.length > 1;
  const ready = subjects.length > 0 && !tooMany && (!!section || !!form.name.trim());

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(undefined);
    const made: ClassView[] = [];
    try {
      for (const subject of subjects) {
        made.push(await post<ClassView>("/v1/classes", {
          name: section ? subjectClassName(grade, section, subject) : form.name, subject, grade, language: form.language,
          ...(section ? { section } : {}),
        }));
      }
    } catch (err) {
      setError(made.length ? t("createdSome", { made: made.map((c) => c.subject).join(", "), error: messageOf(err) }) : messageOf(err));
      setBusy(false);
      if (made.length) { setChosen((list) => list.filter((s) => !made.some((c) => c.subject === s))); onMade(); }
      return;
    }
    // The students the class already has. A subject the teacher does not teach is not asked for them.
    const mine = (existing?.subjects ?? []).filter((c) => classRoleOf(me, c.classCode) === "teacher");
    if (mine.length) {
      const rosters = await Promise.all(mine.map(async (c) => ({ classCode: c.classCode, members: await membersOf(c.classCode).catch(() => []) })));
      const students = mergeStudents(rosters);
      for (const c of made) await copyStudents(students, c.classCode);
    }
    router.push(groupHref(existing ?? { key: sectionKey(made[0]), section: made[0].section }));
  }

  return (
    <Modal open size="md" busy={busy} onClose={onClose} title={t("newClass")} description={t("newClassHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="new-class" className="primary" disabled={busy || !ready}>{busy ? t("working") : t("create")}</button>
        </>
      }>
      <form id="new-class" className="stack" onSubmit={(e) => void create(e)}>
        {error ? <p className="notice bad" role="alert">{error}</p> : null}
        <div className="grid-2">
          <Field id="cg" label={t("grade")}>
            <select id="cg" value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </Field>
          <Field id="csec" label={t("section")} hint={t("sectionLeaveEmpty")}>
            <input id="csec" maxLength={16} value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} />
          </Field>
        </div>
        {!section && <Field id="cn" label={t("className")}><input id="cn" required maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>}
        <fieldset className="pick-subjects">
          <legend><strong>{t("classSubjects")}</strong></legend>
          {COMMON_SUBJECTS.map((s) => (
            <label key={s} className="check">
              <input type="checkbox" checked={has(s) || chosen.includes(s)} disabled={has(s)}
                onChange={(e) => setChosen(e.target.checked ? [...chosen, s] : chosen.filter((x) => x !== s))} />
              {" "}{s}{has(s) && <span className="muted fine"> · {t("subjectAlreadyThere")}</span>}
            </label>
          ))}
        </fieldset>
        <Field id="cs" label={t("anotherSubject")}><input id="cs" maxLength={100} value={form.other} onChange={(e) => setForm({ ...form, other: e.target.value })} /></Field>
        {tooMany && <p className="notice" role="status">{t("sectionNeededForMany")}</p>}
        <Field id="cl" label={t("language")}>
          <select id="cl" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
            {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </Field>
      </form>
    </Modal>
  );
}
