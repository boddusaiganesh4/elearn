"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading } from "@/components/common";
import { get, post } from "@/lib/web/api";
import type { ClassView } from "@/lib/types";
import { isAccount, useMe } from "@/lib/web/me";

export const LANGUAGES: [string, string][] = [
  ["hi", "Hindi"], ["kn", "Kannada"], ["ta", "Tamil"], ["te", "Telugu"], ["mr", "Marathi"], ["bn", "Bengali"],
  ["gu", "Gujarati"], ["ml", "Malayalam"], ["or", "Odia"], ["pa", "Punjabi"], ["as", "Assamese"],
];

export default function Classes() {
  const me = useMe();
  const [list, setList] = useState<ClassView[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", subject: "", grade: "10", language: "hi", teacherName: "" });

  const load = useCallback(() => get<ClassView[]>("/v1/classes").then(setList).catch(setError), []);
  useEffect(() => { void load(); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post("/v1/classes", { name: form.name, subject: form.subject, grade: Number(form.grade), language: form.language, ...(form.teacherName ? { teacherName: form.teacherName } : {}) });
      setForm({ ...form, name: "", subject: "" });
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1>{t("classesTitle")}</h1>
      <ErrorAlert error={error} />
      <div className="grid">
        <section aria-labelledby="list-h">
          <h2 id="list-h" className="sr-only">{t("classesTitle")}</h2>
          {list === null ? <Loading /> : list.length === 0 ? <div className="card"><p>{t("classesEmpty")}</p></div> : (
            list.map((c) => (
              <article className="card" key={c.classCode}>
                <h2>{c.name}</h2>
                <p className="muted">{c.subject}, grade {c.grade}, <span lang={c.language}>{c.language}</span></p>
                <p><span className="sr-only">{t("classCode")}: </span><span className="code-big" style={{ fontSize: "1.5rem" }}>{c.classCode}</span></p>
                <Link className="btn primary" href={`/classes/${c.classCode}`}>{t("open")}<span className="sr-only"> {c.name}</span></Link>
              </article>
            ))
          )}
        </section>
        {me?.role !== "reviewer" && <form className="card" onSubmit={create} aria-labelledby="new-h">
          <h2 id="new-h">{t("newClass")}</h2>
          <Field id="cn" label={t("className")}><input id="cn" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field id="cs" label={t("subject")}><input id="cs" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
          <Field id="cg" label={t("grade")}><input id="cg" type="number" min={1} max={12} required value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} /></Field>
          <Field id="cl" label={t("language")}>
            <select id="cl" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}
            </select>
          </Field>
          {!isAccount(me) && <Field id="ct" label={t("teacherName")}><input id="ct" value={form.teacherName} onChange={(e) => setForm({ ...form, teacherName: e.target.value })} /></Field>}
          <button className="primary" disabled={busy}>{t("create")}</button>
        </form>}
      </div>
    </div>
  );
}
