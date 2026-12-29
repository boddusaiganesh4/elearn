"use client";

/** The class's textbooks. Their chapter lists place chapters in order for students; the class page shows only what was added. */
import { useState } from "react";
import { t } from "@/i18n";
import { Field } from "@/components/common";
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

/** Add, change or remove a textbook. */
export function Textbooks({ classCode, books, chapters, onBooksChanged, onClose }: {
  classCode: string; books: Textbook[]; chapters: ChapterProject[]; onBooksChanged: () => Promise<void>; onClose: () => void;
}) {
  const [editing, setEditing] = useState<Textbook | "new" | null>(null);
  const [error, setError] = useState<unknown>(null);

  async function remove(b: Textbook) {
    if (!window.confirm(t("textbookDeleteConfirm", { name: b.title }))) return;
    setError(null);
    try {
      await del(`/v1/classes/${classCode}/textbooks/${b.id}`);
      await onBooksChanged();
    } catch (e) { setError(e); }
  }

  // One dialog at a time: the form takes the list's place and hands back to it.
  if (editing) {
    return <TextbookDialog classCode={classCode} book={editing === "new" ? null : editing} onClose={() => setEditing(null)}
      onSaved={() => { setEditing(null); void onBooksChanged(); }} />;
  }
  return (
    <Modal open size="md" onClose={onClose} title={t("flTextbooks")} description={t("textbookHelp")}
      footer={
        <>
          <button type="button" onClick={onClose}>{t("close")}</button>
          <button type="button" className="primary" onClick={() => setEditing("new")}><Icon name="plus" size={18} /> {t("textbookAdd")}</button>
        </>
      }>
      {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
      {books.length === 0 ? <p className="muted">{t("textbookNone")}</p> : (
        <ul className="fl-textbooks">
          {books.map((b) => (
            <li key={b.id}>
              <span><strong>{b.title}</strong><small>{t("flChaptersN", { n: b.chapters.length })}</small></span>
              <button type="button" className="small" onClick={() => setEditing(b)}><Icon name="pen" size={16} /> {t("textbookEdit")}<span className="sr-only"> {b.title}</span></button>
              {!chapters.some((c) => c.textbook?.id === b.id) && <button type="button" className="small ghost" onClick={() => void remove(b)}>{t("textbookDelete")}<span className="sr-only"> {b.title}</span></button>}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
