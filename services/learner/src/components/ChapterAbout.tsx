/** "About this chapter" and the three tips on how a chapter works. */
import { useState } from "react";
import { updateProfile } from "../db/db";
import { t } from "../i18n";
import { useChapter } from "../state/chapter";
import { Dialog } from "./Dialog";
import { hasLesson } from "../voice/lesson";

export function AboutChapter({ onClose }: { onClose: () => void }) {
  const { data } = useChapter();
  const license = data.pack.manifest.license;
  const checked = data.content.paragraphs.every((p) => p.sentences.every((s) => s.status === "verified"));
  return (
    <Dialog sheet title={t("chapter.about")} onClose={onClose}>
      <ul className="about-list">
        {checked && <li>✓ {t("para.verified")}</li>}
        <li>{t("chapter.version", { v: data.pack.version })}</li>
        <li>{t("chapter.licence", { name: license.name })}</li>
        {hasLesson(data.pack.manifest) && <li>{t("chapter.lesson_voices")}</li>}
      </ul>
    </Dialog>
  );
}

export function Tips({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(1);
  const done = () => {
    void updateProfile({ tipsSeen: true });
    onClose();
  };
  return (
    <Dialog sheet title={t(`tips.${step}.title`)} onClose={done}>
      <p>{t(`tips.${step}.body`)}</p>
      <p className="muted small">{t("tips.count", { n: step })}</p>
      <button type="button" className="btn" onClick={() => (step < 3 ? setStep(step + 1) : history.state?.sheet ? (done(), history.back()) : done())}>
        {t(step < 3 ? "tips.next" : "tips.done")}
      </button>
    </Dialog>
  );
}
