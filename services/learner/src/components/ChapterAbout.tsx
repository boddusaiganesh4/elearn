/** "About this chapter" and the three tips on how a chapter works. */
import { useState } from "react";
import { updateProfile } from "../db/db";
import { t } from "../i18n";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { closeSheet, Dialog } from "./Dialog";
import { Row } from "./Rows";
import { hasLesson } from "../voice/lesson";

export function AboutChapter({ onClose }: { onClose: () => void }) {
  const { data } = useChapter();
  const teacher = useApp().classes.find((c) => c.classCode === data.classCode)?.index.teacherName;
  const pages = data.content.pages;
  const license = data.pack.manifest.license;
  const checked = data.content.paragraphs.every((p) => p.sentences.every((s) => s.status === "verified"));
  return (
    <Dialog sheet title={t("chapter.about")} onClose={onClose}>
      <div className="list">
        {checked && <Row title={teacher ? t("read.checked_by", { name: teacher }) : t("para.verified")} sub={t("chapter.checked_sub")} />}
        {pages && <Row title={t("chapter.follows")} sub={t("chapter.follows_sub", { from: pages[0].label, to: pages[pages.length - 1].label })} />}
        <Row title={t("chapter.version", { v: data.pack.version })} sub={t("chapter.licence", { name: license.name })} />
      </div>
      {hasLesson(data.pack.manifest) && <p className="muted small">{t("chapter.lesson_voices")}</p>}
    </Dialog>
  );
}

export function Tips({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(1);
  const done = () => {
    void updateProfile({ tipsSeen: true });
    onClose();
  };
  const leave = () => closeSheet(done);
  return (
    <Dialog sheet title={t(`tips.${step}.title`)} onClose={done}>
      <p>{t(`tips.${step}.body`)}</p>
      <p className="muted small">{t("tips.count", { n: step })}</p>
      <button type="button" className="btn" onClick={() => (step < 3 ? setStep(step + 1) : leave())}>
        {t(step < 3 ? "tips.next" : "tips.done")}
      </button>
      {step < 3 && <button type="button" className="link-btn" onClick={leave}>{t("tips.skip")}</button>}
    </Dialog>
  );
}
