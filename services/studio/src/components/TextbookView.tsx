"use client";

import Link from "next/link";
import { useState } from "react";
import { t } from "@/i18n";
import { Field, StatusChip } from "@/components/common";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/ui";
import { del, messageOf, post, put } from "@/lib/web/api";
import type { ChapterProject, Textbook } from "@/lib/types";

/** Add a textbook, or change the title and chapter list of one. */
function TextbookDialog({ classCode, book, onClose, onSaved }: { classCode: string; book: Textbook | null; onClose: () => void; onSaved: (id: string) => void }) {
  const [title, setTitle] = useState(book?.title ?? "");
  const [chapters, setChapters] = useState(book?.chapters.map((c) => c.title).join("\n") ?? "");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { title, chapters: chapters.split("\n") };
      const url = `/v1/classes/${classCode}/textbooks`;
      const saved = book ? await put<Textbook>(`${url}/${book.id}`, body) : await post<Textbook>(url, body);
      onSaved(saved.id);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <Modal open size="md" busy={busy} onClose={onClose} title={book ? t("textbookEdit") : t("textbookAdd")} description={t("textbookHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="textbook" className="primary" disabled={busy || !title.trim() || !chapters.trim()}>{busy ? t("working") : t("save")}</button>
        </>
      }>
      <form id="textbook" className="stack" onSubmit={(e) => void save(e)}>
        {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
        <Field id="bt" label={t("textbookName")}><input id="bt" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field id="bc" label={t("textbookChapters")} hint={t("textbookChaptersHelp")}>
          <textarea id="bc" rows={10} required value={chapters} onChange={(e) => setChapters(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

type Props = {
  classCode: string;
  books: Textbook[];
  chapters: ChapterProject[];
  canChange: boolean;
  onBooksChanged: () => Promise<void>;
  onAddChapter: (place: { id: string; number: number }) => void;
};

/** The class's chapters as the textbook lists them: what has been added, and who has it. */
export function TextbookView({ classCode, books, chapters, canChange, onBooksChanged, onAddChapter }: Props) {
  const [chosen, setChosen] = useState("");
  const [editing, setEditing] = useState<"new" | "edit" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const book = books.find((b) => b.id === chosen) ?? books[0];
  const at = (number: number) => chapters.find((c) => c.textbook?.id === book?.id && c.textbook?.number === number);
  const used = !!book && chapters.some((c) => c.textbook?.id === book.id);
  /** Added chapters that are on no textbook's list, so nothing added is ever missing from the list view. */
  const loose = chapters.filter((c) => !books.some((b) => b.id === c.textbook?.id));

  async function remove(b: Textbook) {
    if (!window.confirm(t("textbookDeleteConfirm", { name: b.title }))) return;
    setError(null);
    try {
      await del(`/v1/classes/${classCode}/textbooks/${b.id}`);
      setChosen("");
      await onBooksChanged();
    } catch (e) { setError(e); }
  }

  return (
    <div className="card textbook-view">
      {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
      {!book ? (
        <div className="empty-state">
          <p>{t("textbookNone")}</p>
          {canChange && <button type="button" className="primary" onClick={() => setEditing("new")}><Icon name="plus" size={18} /> {t("textbookAdd")}</button>}
        </div>
      ) : (
        <>
          <div className="textbook-bar">
            <label className="sr-only" htmlFor="book-pick">{t("textbook")}</label>
            <select id="book-pick" value={book.id} onChange={(e) => setChosen(e.target.value)}>
              {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
            {canChange && (
              <>
                <button type="button" onClick={() => setEditing("edit")}><Icon name="pen" size={18} /> {t("textbookEdit")}</button>
                <button type="button" onClick={() => setEditing("new")}><Icon name="plus" size={18} /> {t("textbookAdd")}</button>
                {!used && <button type="button" className="ghost" onClick={() => void remove(book)}>{t("textbookDelete")}</button>}
              </>
            )}
          </div>
          <div className="table-wrap">
            <table className="table chapter-table">
              <thead><tr><th>{t("chapterNo")}</th><th>{t("chapterWord")}</th><th>{t("statusColumn")}</th><th>{t("studentsWhoHave")}</th><th><span className="sr-only">{t("actionColumn")}</span></th></tr></thead>
              <tbody>
                {book.chapters.map((line) => {
                  const c = at(line.number);
                  return (
                    <tr key={line.number}>
                      <td className="ct-no">{line.number}</td>
                      <td className="ct-title">{c ? c.title : line.title}</td>
                      <td className="ct-status">{c ? <StatusChip status={c.status} /> : <span className="chip">{t("notAdded")}</span>}</td>
                      <td className={c?.delivery ? "ct-have" : "ct-have ct-none"}>{c?.delivery ? t("haveOfStudents", { have: c.delivery.have, students: c.delivery.students }) : "–"}</td>
                      <td className="ct-act">
                        {c ? <Link className="btn small" href={`/classes/${classCode}/chapters/${c.chapterId}`}>{t("openWord")}<span className="sr-only"> {c.title}</span></Link>
                          : canChange && <button type="button" className="small" onClick={() => onAddChapter({ id: book.id, number: line.number })}>{t("addChapter")}<span className="sr-only">: {line.title}</span></button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {loose.length > 0 && (
        <div className="table-wrap loose-chapters">
          <h3>{t("otherChapters")}</h3>
          <table className="table chapter-table">
            <thead><tr><th>{t("chapterWord")}</th><th>{t("statusColumn")}</th><th>{t("studentsWhoHave")}</th><th><span className="sr-only">{t("actionColumn")}</span></th></tr></thead>
            <tbody>
              {loose.map((c) => (
                <tr key={c.chapterId}>
                  <td className="ct-title">{c.title}</td>
                  <td className="ct-status"><StatusChip status={c.status} /></td>
                  <td className={c.delivery ? "ct-have" : "ct-have ct-none"}>{c.delivery ? t("haveOfStudents", { have: c.delivery.have, students: c.delivery.students }) : "–"}</td>
                  <td className="ct-act"><Link className="btn small" href={`/classes/${classCode}/chapters/${c.chapterId}`}>{t("openWord")}<span className="sr-only"> {c.title}</span></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <TextbookDialog classCode={classCode} book={editing === "edit" && book ? book : null} onClose={() => setEditing(null)}
          onSaved={(id) => { setEditing(null); setChosen(id); void onBooksChanged(); }} />
      )}
    </div>
  );
}
