/** Which language this chapter is read in (UI §6.8). Buttons and menus keep the app language. */
import { t } from "../i18n";
import { languageName, type ChapterLanguage } from "../lib/chapterLanguage";
import { closeSheet, Dialog } from "./Dialog";
import { Icon } from "./Icon";

export function LanguagePicker({ current, classLanguage, english, onPick, onClose }: {
  current: ChapterLanguage;
  classLanguage: string;
  /** The teacher added English for this chapter. */
  english: boolean;
  onPick: (language: ChapterLanguage) => void;
  onClose: () => void;
}) {
  const rows: { id: ChapterLanguage; code: string; there: boolean }[] = [
    { id: "en", code: "en", there: english },
    { id: "class", code: classLanguage, there: true },
  ];
  return (
    <Dialog sheet title={t("language.title")} onClose={onClose}>
      <p className="muted small">{t("language.note")}</p>
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          className="lang-row"
          aria-pressed={current === row.id}
          disabled={!row.there}
          onClick={() => {
            if (row.id !== current) onPick(row.id);
            closeSheet(onClose);
          }}
        >
          <span className="lang-name" lang={row.code}>{languageName(row.code)}</span>
          <span className="muted small">{t(row.there ? "language.on_phone" : "language.not_added")}</span>
          <span className="lang-mark">{current === row.id && <Icon name="check" />}</span>
        </button>
      ))}
    </Dialog>
  );
}
