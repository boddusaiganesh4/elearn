"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert } from "@/components/common";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/ui";
import { setHome } from "@/lib/web/roster";
import type { AppHome } from "@/lib/types";

/** What one student's app opens on: the usual home, or one large voice button. Mostly for students who cannot see the screen. */
export function HomePicker({ value, onChange }: { value: AppHome; onChange: (v: AppHome) => void }) {
  return (
    <div>
      <fieldset className="vh-pick">
        <legend>{t("homeLegend")}</legend>
        <label>
          <input type="radio" name="home" checked={value === "standard"} onChange={() => onChange("standard")} />
          <span className="vh-phone" aria-hidden="true"><i /><i /><i /><i /></span>
          <span><b>{t("homeStandard")}</b><small>{t("homeStandardHelp")}</small></span>
        </label>
        <label>
          <input type="radio" name="home" checked={value === "voice"} onChange={() => onChange("voice")} />
          <span className="vh-phone voice" aria-hidden="true"><u /></span>
          <span><b>{t("homeVoice")}</b><small>{t("homeVoiceHelp")}</small></span>
        </label>
      </fieldset>
      <p className="muted fine vh-private"><Icon name="lock" size={16} /> {t("homePrivate")}</p>
    </div>
  );
}

export const HomeChip = ({ home }: { home?: AppHome }) => (home === "voice" ? <span className="chip vh-chip">{t("homeVoice")}</span> : <span className="muted">{t("homeStandard")}</span>);

/** A student's profile: how their app opens. */
export function StudentProfile({ student, classCode, about, onClose, onSaved }: {
  student: { userId: string; name: string; home?: AppHome }; classCode: string; about: string; onClose: () => void; onSaved: (message: string) => void;
}) {
  const [home, setPicked] = useState<AppHome>(student.home ?? "standard");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setHome(classCode, student.userId, home);
      onSaved(t("homeSaved", { name: student.name, home: t(home === "voice" ? "homeVoice" : "homeStandard") }));
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }
  return (
    <Modal open size="md" busy={busy} onClose={onClose} title={student.name} description={about}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="button" className="primary" onClick={() => void save()} disabled={busy}>{busy ? t("working") : t("save")}</button>
        </>
      }>
      <ErrorAlert error={error} />
      <HomePicker value={home} onChange={setPicked} />
    </Modal>
  );
}
