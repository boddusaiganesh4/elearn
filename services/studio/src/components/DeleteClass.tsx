"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Field } from "@/components/common";
import { Modal } from "@/components/ui";
import { t } from "@/i18n";
import { del, messageOf } from "@/lib/web/api";
import type { ClassView } from "@/lib/types";

/** The class's danger area. Deleting asks for the class code to be typed, because it removes every chapter and question. */
export function DeleteClass({ cls, chapterCount, onDeleted }: { cls: ClassView; chapterCount: number; onDeleted: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await del(`/v1/classes/${cls.classCode}`);
      onDeleted(cls.name);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <section className="card danger-card" aria-labelledby="del-class-h">
      <h2 id="del-class-h">{t("dangerZone")}</h2>
      <p className="muted">{t("deleteClassHelp")}</p>
      <button type="button" className="danger" onClick={() => { setTyped(""); setError(null); setOpen(true); }}>
        <Icon name="trash" size={16} /> {t("deleteClass")}
      </button>
      {open && (
        <Modal open size="sm" busy={busy} onClose={() => setOpen(false)} title={t("deleteClassTitle", { name: cls.name })} description={t("deleteClassBody", { n: chapterCount })}
          footer={
            <>
              <button type="button" onClick={() => setOpen(false)} disabled={busy}>{t("cancel")}</button>
              <button type="submit" form="delete-class" className="danger-solid" disabled={busy || typed.trim().toUpperCase() !== cls.classCode}>{busy ? t("working") : t("deleteClass")}</button>
            </>
          }>
          <form id="delete-class" className="stack" onSubmit={(e) => { e.preventDefault(); if (typed.trim().toUpperCase() === cls.classCode) void remove(); }}>
            {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
            <Field id="dc" label={t("deleteClassType", { code: cls.classCode })}>
              <input id="dc" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
            </Field>
          </form>
        </Modal>
      )}
    </section>
  );
}
