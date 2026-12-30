"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { Art, subjectCover } from "@/components/flow/Cover";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { Suspense, use, useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { Blank, PageProblem } from "@/components/Blank";
import { ErrorAlert, Field, Loading } from "@/components/common";
import { Waiting } from "@/components/GroupCard";
import { Icon } from "@/components/icons";
import { NewAccount } from "@/components/people";
import { HomeChip, HomePicker, StudentProfile } from "@/components/HomePicker";
import { Avatar, Breadcrumb, MenuButton, Modal, Pagination, Tabs, ToastProvider, usePaged, useToast } from "@/components/ui";
import { LANGUAGES } from "@/lib/languages";
import { ApiProblem, get, messageOf, post } from "@/lib/web/api";
import { classTone } from "@/lib/web/classTheme";
import { COMMON_SUBJECTS, countText, groupClasses, groupName, subjectClassName, subjectTone, type ClassGroup } from "@/lib/web/groups";
import { classRoleOf, useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import { addStudent, copyStudents, downloadClassList, membersOf, mergeStudents, removeStudent, type ClassStudent, type Member, type Missed } from "@/lib/web/roster";
import type { AppHome } from "@/lib/types";
import { setQuery, useUrlParam } from "@/lib/web/urlState";
import type { ChapterProject, ClassView, Textbook } from "@/lib/types";
import "../../classes/class.css";
import "../../classes.css";
import "../../pages.css";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";
const PER_PAGE = 20;
/** A class has only a handful of subjects, so their pages are smaller than the students'. */
const SUBJECT_PAGE_SIZES = [4, 8, 12] as const;
const TABS = ["subjects", "students"] as const;

type Detail = { books: Textbook[]; chapters: ChapterProject[]; members: Member[] };

/** One class: a grade and section, with its subjects and the students who take them. */
export default function ClassGroupPage({ params }: { params: Promise<{ group: string }> }) {
  const { group } = use(params);
  let key = group;
  try { key = decodeURIComponent(group); } catch { /* not an encoded name: use it as it is */ }
  // The tab lives in the URL (useSearchParams), which needs a Suspense boundary.
  return <Suspense fallback={<div className="page"><Loading /></div>}><ToastProvider><ClassGroupHome groupKey={key.toLowerCase()} /></ToastProvider></Suspense>;
}

function ClassGroupHome({ groupKey }: { groupKey: string }) {
  const me = useMe();
  const toast = useToast();
  const overview = useOverview();
  const [data, setData] = useState<{ group?: ClassGroup; details: Map<string, Detail> } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tab, setTab] = useUrlParam("tab", TABS, "subjects");
  const [adding, setAdding] = useState<"subject" | "student" | null>(null);
  // "Add students" in the side bar arrives as ?add=1.
  const askedToAdd = useSearchParams().get("add") === "1";
  const closeAdd = () => { setAdding(null); setQuery({ add: null }); };
  const [made, setMade] = useState<{ name: string; email: string; password: string; invited?: boolean } | null>(null);
  const [removing, setRemoving] = useState<ClassStudent | null>(null);
  const [profile, setProfile] = useState<ClassStudent | null>(null);
  const [subjectsPerPage, setSubjectsPerPage] = useState<number>(SUBJECT_PAGE_SIZES[0]);
  const subjectPages = usePaged(data?.group?.subjects ?? [], subjectsPerPage, String(subjectsPerPage));

  const load = useCallback(async () => {
    try {
      const group = groupClasses(await get<ClassView[]>("/v1/classes")).find((g) => g.section && g.key === groupKey);
      const details = new Map<string, Detail>(await Promise.all((group?.subjects ?? []).map(async (c) => {
        const [books, chapters, members] = await Promise.all([
          get<Textbook[]>(`/v1/classes/${c.classCode}/textbooks`), get<ChapterProject[]>(`/v1/classes/${c.classCode}/chapters`), membersOf(c.classCode),
        ]);
        return [c.classCode, { books, chapters, members }] as const;
      })));
      setData({ group, details });
      setError(null);
    } catch (e) { setError(e); }
  }, [groupKey]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);

  if (!data) return error ? <PageProblem error={error} /> : <div className="page"><Loading /></div>;
  const { group, details } = data;
  if (!group) {
    return (
      <div className="page">
        <Blank icon="search" level={1} title={t("notFoundTitle")} actions={<Link className="btn primary" href="/">{t("navClasses")}</Link>}><p>{t("notFoundHelp")}</p></Blank>
      </div>
    );
  }

  const name = groupName(group);
  const students = mergeStudents(group.subjects.map((c) => ({ classCode: c.classCode, members: details.get(c.classCode)?.members ?? [] })));
  /** The subjects whose list of students this person may change. */
  const mine = group.subjects.filter((c) => classRoleOf(me, c.classCode) === "teacher").map((c) => c.classCode);
  const canCreate = !!me && me.role !== "reviewer" && me.role !== "student" && me.approved !== false;
  const subjectsOf = (codes: string[]) => group.subjects.filter((c) => codes.includes(c.classCode)).map((c) => c.subject).join(", ");
  const waiting = new Map((overview.data?.waitingQuestions ?? []).map((w) => [w.classCode, w.count]));
  const notTaught = group.subjects.map((c) => c.classCode).filter((code) => !mine.includes(code));
  const refresh = async () => { await load(); overview.reload(); };

  async function addToRest(s: ClassStudent) {
    setError(null);
    try {
      const { missed } = await addStudent(mine.filter((code) => !s.codes.includes(code)), { email: s.email });
      report(s.name, mine.length, missed);
    } catch (e) { setError(e); }
    await refresh();
  }

  function report(student: string, asked: number, missed: Missed[]) {
    if (missed.length) toast(t("studentAddedSome", { name: student, subjects: subjectsOf(missed.map((m) => m.classCode)) }));
    else toast(asked === 1 ? t("studentAddedOne", { name: student }) : t("studentAdded", { name: student, n: asked }));
  }

  return (
    <div className="page class-page">
      <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { label: name }]} />
      <header className={`a-hero a-in tone-${classTone(group.subjects[0])}`}>
        <Art name="book" className="a-float" />
        <h1>{name}</h1>
        <p>{t("gradeN", { n: group.grade })} · {countText(group.subjects.length, "subjectsOne", "subjectsMany")}</p>
        <ul className="a-hero-stats">
          <li><button type="button" onClick={() => setTab("students")}><Icon name="people" size={18} /><b>{students.length}</b>{t(students.length === 1 ? "flStudentWord" : "flStudentsWord")}</button></li>
          {canCreate && mine.length > 0 && <li><button type="button" onClick={() => setAdding("student")}><Icon name="plus" size={18} />{t("newAddStudents")}</button></li>}
        </ul>
      </header>
      <ErrorAlert error={error} />

      <Tabs label={name} idBase="grp" value={tab} onChange={setTab} tabs={[
        { id: "subjects" as const, label: t("classSubjects"), count: group.subjects.length },
        { id: "students" as const, label: t("studentsTitle"), count: students.length },
      ]} />
      <div role="tabpanel" id="grp-panel" aria-labelledby={`grp-tab-${tab}`}>
        {tab === "subjects" ? (
          <section aria-labelledby="sub-h">
            <h2 id="sub-h" className="sr-only">{t("classSubjects")}</h2>
            <ul className="sj-rows">
              {subjectPages.visible.map((c, n) => {
                const d = details.get(c.classCode);
                const published = d?.chapters.filter((x) => x.publishedVersion).length ?? 0;
                // Every chapter of its textbooks, plus the chapters that are on no textbook's list.
                const total = (d?.books.reduce((n, b) => n + b.chapters.length, 0) ?? 0)
                  + (d?.chapters.filter((x) => !x.textbook || !d.books.some((b) => b.id === x.textbook?.id)).length ?? 0);
                const who = c.teacherName ? (c.teacherName === me?.name ? t("nameYou", { name: c.teacherName }) : c.teacherName) : "";
                const cover = subjectCover(c.subject);
                return (
                  <li key={c.classCode} className={`sj-row a-in tone-${subjectTone(c.subject)}`} style={{ "--i": Math.min(n + 1, 8) } as CSSProperties}>
                    <span className="a-cover" aria-hidden="true"><Art name={cover.art} /></span>
                    <div>
                      <h3><Link href={`/classes/${c.classCode}`}>{c.subject}</Link></h3>
                      <p>{[who, d?.books.map((b) => b.title).join(", ")].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="sj-progress">
                      <span className="sj-bar" aria-hidden="true"><span style={{ width: `${total ? (published / total) * 100 : 0}%` }} /></span>
                      <small>{total ? t("publishedOfChapters", { n: published, total }) : t("noChaptersYet")}</small>
                    </div>
                    <p className="sj-flag"><Waiting questions={waiting.get(c.classCode) ?? 0} review={c.counts?.review ?? 0} failed={c.counts?.failed ?? 0} /></p>
                    <span className="sj-go" aria-hidden="true"><Icon name="arrow" size={18} /></span>
                  </li>
                );
              })}
            </ul>
            {canCreate && <button type="button" className="sj-add" onClick={() => setAdding("subject")}><Icon name="plus" size={18} /> {t("addSubject")}</button>}
            <Pagination label={t("pagination")} page={subjectPages.page} pageSize={subjectsPerPage} total={group.subjects.length}
              sizes={SUBJECT_PAGE_SIZES} onPage={subjectPages.setPage} onPageSize={setSubjectsPerPage} />
          </section>
        ) : (
          <>
            <Students group={group} students={students} mine={mine} canAdd={mine.length > 0} onAdd={() => setAdding("student")}
              onAddToRest={(s) => void addToRest(s)} onRemove={setRemoving} onProfile={setProfile} subjectsOf={subjectsOf} notTaught={notTaught} />
            <Invite />
          </>
        )}
      </div>

      {adding === "subject" && (
        <AddSubjectDialog group={group} students={students} onClose={() => setAdding(null)}
          onAdded={(subject, missed) => {
            setAdding(null);
            toast(missed ? t("studentsNotCopied", { n: missed }) : t("subjectAdded", { subject }));
            void refresh();
          }} />
      )}
      {(adding === "student" || (askedToAdd && canCreate && mine.length > 0)) && (
        <AddStudentDialog name={name} classCodes={mine} onClose={closeAdd}
          onAdded={(r) => {
            closeAdd();
            if (r.temporaryPassword) setMade({ name: r.member.name, email: r.member.email, password: r.temporaryPassword, invited: r.invited });
            if (!r.temporaryPassword || r.missed.length) report(r.member.name, mine.length, r.missed);
            void refresh();
          }} />
      )}
      {made && <NewAccount account={made} onClose={() => setMade(null)} />}
      {profile && (
        <StudentProfile student={profile} classCode={profile.codes.find((code) => mine.includes(code)) ?? profile.codes[0]} about={`${profile.email} · ${name}`}
          onClose={() => setProfile(null)} onSaved={(message) => { setProfile(null); toast(message); void refresh(); }} />
      )}
      {removing && (
        <Modal open size="sm" title={t("removeTitle", { name: removing.name })} onClose={() => setRemoving(null)}
          footer={
            <>
              <button type="button" onClick={() => setRemoving(null)}>{t("cancel")}</button>
              <button type="button" className="danger-solid" onClick={() => {
                const s = removing;
                setRemoving(null);
                void removeStudent(s.codes.filter((code) => mine.includes(code)), s.userId).then((missed) => {
                  if (missed.length) setError(new Error(`${subjectsOf(missed.map((m) => m.classCode))}: ${missed[0].message}`));
                  else toast(t("memberRemoved", { name: s.name }));
                  return refresh();
                });
              }}>{t("removeFromClass")}</button>
            </>
          }>
          <p>{t("removeStudentBody", { subjects: subjectsOf(removing.codes.filter((code) => mine.includes(code))) })}</p>
        </Modal>
      )}
    </div>
  );
}

function Students({ group, students, mine, canAdd, notTaught, subjectsOf, onAdd, onAddToRest, onRemove, onProfile }: {
  group: ClassGroup; students: ClassStudent[]; mine: string[]; canAdd: boolean; notTaught: string[]; subjectsOf: (codes: string[]) => string;
  onAdd: () => void; onAddToRest: (s: ClassStudent) => void; onRemove: (s: ClassStudent) => void; onProfile: (s: ClassStudent) => void;
}) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ by: "name" | "added"; down: boolean }>({ by: "name", down: false });
  const [failed, setFailed] = useState<unknown>(null);
  const needle = search.trim().toLowerCase();
  const found = students.filter((s) => !needle || `${s.name} ${s.email}`.toLowerCase().includes(needle))
    .sort((a, b) => (sort.by === "name" ? a.name.localeCompare(b.name) : a.addedAt.localeCompare(b.addedAt)) * (sort.down ? -1 : 1));
  const paged = usePaged(found, PER_PAGE, needle);
  const header = (by: "name" | "added", label: string) => (
    <th scope="col" aria-sort={sort.by === by ? (sort.down ? "descending" : "ascending") : undefined}>
      <button type="button" className="th-sort" onClick={() => setSort({ by, down: sort.by === by && !sort.down })}>
        {label} <span className={`sort-ind${sort.by === by ? " on" : ""}`} aria-hidden="true">{sort.by === by && sort.down ? "↓" : "↑"}</span>
      </button>
    </th>
  );
  function download() {
    setFailed(null);
    const own = group.subjects.filter((c) => mine.includes(c.classCode));
    downloadClassList(own, `class-${group.key}-students.csv`).catch(setFailed);
  }
  const total = group.subjects.length;
  const addButton = canAdd ? <button type="button" className="primary" onClick={onAdd}><Icon name="plus" size={18} /> {t("addStudent")}</button> : undefined;

  return (
    <section className="card table-card" aria-labelledby="stu-h">
      <div className="list-toolbar in-card">
        <h2 id="stu-h">{t("studentsTitle")}</h2>
        {students.length > 0 && (
          <div className="search">
            <label htmlFor="gs" className="sr-only">{t("findPeople")}</label>
            <span className="search-icon" aria-hidden="true"><Icon name="search" size={18} /></span>
            <input id="gs" type="search" placeholder={t("findMemberPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        )}
        <span className="spacer" />
        {students.length > 0 && canAdd && <button type="button" onClick={download}><Icon name="download" size={18} /> {t("downloadPeople")}</button>}
        {students.length > 0 && addButton}
      </div>
      <ErrorAlert error={failed} />
      {canAdd && <p className="notice once-note" role="note">{t("studentsOnceNote", { name: groupName(group) })}{notTaught.length > 0 ? ` ${t("notTaughtNote", { subjects: subjectsOf(notTaught) })}` : ""}</p>}
      {students.length === 0 ? (
        <Blank icon="people" title={t("studentsNoneTitle")} actions={addButton}><p>{t("classNoStudents")}</p></Blank>
      ) : found.length === 0 ? <Blank icon="search" title={t("noClassMembersMatch")} /> : (
        <div className="table-wrap">
          <table className="people-table">
            <thead>
              <tr>
                {header("name", t("colPerson"))}
                <th scope="col">{t("colSubjects")}</th>
                {canAdd && <th scope="col">{t("homeColumn")}</th>}
                {header("added", t("colCreated"))}
                <th scope="col" className="col-actions"><span className="sr-only">{t("colActions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {paged.visible.map((s) => {
                const missing = group.subjects.map((c) => c.classCode).filter((code) => !s.codes.includes(code));
                return (
                  <tr key={s.userId}>
                    <th scope="row">
                      <div className="person">
                        <Avatar name={s.name} />
                        <div className="person-text">
                          <span className="person-name">{s.name}{s.disabled && <span className="status-pill status-disabled"><span className="dot" aria-hidden="true" />{t("status_disabled")}</span>}</span>
                          <span className="person-email">{s.email}</span>
                        </div>
                      </div>
                    </th>
                    <td>
                      {missing.length === 0 ? <span className="chip ok">{t("allSubjectsN", { n: total })}</span> : (
                        <><span className="chip warn">{t("someSubjects", { have: s.codes.length, total })}</span> <span className="muted fine">{t("missingSubjects", { subjects: subjectsOf(missing) })}</span></>
                      )}
                    </td>
                    {canAdd && <td><HomeChip home={s.home} /></td>}
                    <td className="mem-date"><time dateTime={s.addedAt}>{new Date(s.addedAt).toLocaleDateString([], { dateStyle: "medium" })}</time></td>
                    <td className="col-actions">
                      <div className="row-tools">
                        {!s.disabled && missing.some((code) => mine.includes(code)) && <button type="button" className="small" onClick={() => onAddToRest(s)}>{t("addToRest")}<span className="sr-only">: {s.name}</span></button>}
                        {s.home && <button type="button" className="small" onClick={() => onProfile(s)}>{t("profile")}<span className="sr-only">: {s.name}</span></button>}
                        {s.codes.some((code) => mine.includes(code)) && <MenuButton label={t("actionsFor", { name: s.name })} items={[{ label: t("removeFromClass"), danger: true, onSelect: () => onRemove(s) }]} />}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination label={t("pagination")} page={paged.page} pageSize={PER_PAGE} total={found.length} onPage={paged.setPage} />
    </section>
  );
}

function Invite() {
  const [qr, setQr] = useState("");
  useEffect(() => { QRCode.toDataURL(LEARNER_ORIGIN, { margin: 1, width: 320 }).then(setQr).catch(() => setQr("")); }, []);
  return (
    <section className="card share-card" aria-labelledby="inv-h">
      <div className="share-text">
        <h2 id="inv-h">{t("inviteTitle")}</h2>
        <p className="muted">{t("inviteHelp")}</p>
        <p><a href={LEARNER_ORIGIN} target="_blank" rel="noreferrer">{LEARNER_ORIGIN.replace(/^https?:\/\//, "")}</a></p>
      </div>
      {qr && (
        <figure className="qr-box">
          <figcaption>{t("scanOpen")}</figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={t("qrAlt")} />
        </figure>
      )}
    </section>
  );
}

function AddSubjectDialog({ group, students, onClose, onAdded }: {
  group: ClassGroup; students: ClassStudent[]; onClose: () => void; onAdded: (subject: string, studentsMissed: number) => void;
}) {
  // The language most of the class's subjects use.
  const usual = group.subjects.map((c) => c.language).sort((a, b) =>
    group.subjects.filter((c) => c.language === b).length - group.subjects.filter((c) => c.language === a).length)[0];
  const [form, setForm] = useState({ subject: "", language: usual, book: "", chapters: "", copy: true });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const has = (subject: string) => group.subjects.some((c) => c.subject.toLowerCase() === subject.trim().toLowerCase());
  const taken = !!form.subject.trim() && has(form.subject);
  const count = students.filter((s) => !s.disabled).length;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const section = group.section!;
      const made = await post<ClassView>("/v1/classes", {
        name: subjectClassName(group.grade, section, form.subject), subject: form.subject, grade: group.grade, language: form.language, section,
        ...(form.book.trim() ? { textbook: { title: form.book, chapters: form.chapters.split("\n") } } : {}),
      });
      onAdded(made.subject, form.copy ? await copyStudents(students, made.classCode) : 0);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <Modal open size="md" busy={busy} onClose={onClose} title={t("addSubjectTitle", { name: groupName(group) })} description={t("addSubjectHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="add-subject" className="primary" disabled={busy || !form.subject.trim() || taken || (!!form.book.trim() && !form.chapters.trim())}>{busy ? t("working") : t("addSubject")}</button>
        </>
      }>
      <form id="add-subject" className="stack" onSubmit={(e) => void add(e)}>
        {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
        <Field id="as-s" label={t("subject")} error={taken ? t("subjectAlreadyThere") : undefined}>
          <input id="as-s" required maxLength={100} list="as-list" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
        </Field>
        <datalist id="as-list">{COMMON_SUBJECTS.filter((s) => !has(s)).map((s) => <option key={s} value={s} />)}</datalist>
        <Field id="as-l" label={t("language")}>
          <select id="as-l" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
            {LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </Field>
        <Field id="as-b" label={t("textbookOptional")} hint={t("textbookHelp")}>
          <input id="as-b" maxLength={200} value={form.book} onChange={(e) => setForm({ ...form, book: e.target.value })} />
        </Field>
        {form.book.trim() && (
          <Field id="as-c" label={t("textbookChapters")} hint={t("textbookChaptersHelp")}>
            <textarea id="as-c" rows={6} value={form.chapters} onChange={(e) => setForm({ ...form, chapters: e.target.value })} />
          </Field>
        )}
        {count > 0 && <label className="check"><input type="checkbox" checked={form.copy} onChange={(e) => setForm({ ...form, copy: e.target.checked })} /> {t("copyStudentsLabel", { n: count, name: groupName(group) })}</label>}
      </form>
    </Modal>
  );
}

function AddStudentDialog({ name, classCodes, onClose, onAdded }: {
  name: string; classCodes: string[]; onClose: () => void; onAdded: (r: Awaited<ReturnType<typeof addStudent>>) => void;
}) {
  const [v, setV] = useState({ email: "", name: "" });
  const [home, setHome] = useState<AppHome>("standard");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const fieldError = (path: string) => (error instanceof ApiProblem ? error.problem.errors?.find((e) => e.path === path)?.message : undefined);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Only a chosen Voice home is sent: a student who already has it in another class keeps it.
      onAdded(await addStudent(classCodes, { ...v, ...(home === "voice" ? { home } : {}) }));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <Modal open size="md" busy={busy} onClose={onClose} title={t("addStudent")} description={t("addStudentHelp", { name })}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="add-student" className="primary" disabled={busy || !v.email.trim()}>{busy ? t("working") : t("add")}</button>
        </>
      }>
      <form id="add-student" className="stack" onSubmit={(e) => void submit(e)} noValidate>
        <ErrorAlert error={error} />
        <Field id="st-e" label={t("email")} error={fieldError("/email")}>
          <input id="st-e" type="email" autoComplete="off" spellCheck={false} required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <Field id="st-n" label={t("newPersonName")} hint={t("newStudentHelp")} error={fieldError("/name")}>
          <input id="st-n" autoComplete="off" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <HomePicker value={home} onChange={setHome} />
      </form>
    </Modal>
  );
}
