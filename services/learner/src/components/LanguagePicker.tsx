/** Which language this chapter is read in (UI §6.8). Menus and the other chapters keep the app language. */
import { t } from "../i18n";
import { languageName, pickerLanguages } from "../lib/chapterLanguage";
import { closeSheet, Dialog } from "./Dialog";
import { Row } from "./Rows";

export function LanguagePicker({ current, classLanguage, available, onPick, onClose }: {
  current: string;
  classLanguage: string;
  /** The languages this chapter has. */
  available: string[];
  onPick: (language: string) => void;
  onClose: () => void;
}) {
  return (
    <Dialog sheet title={t("language.title")} onClose={onClose}>
      <p className="muted small">{t("language.note")}</p>
      <div className="list">
        {pickerLanguages(classLanguage).map((code) => (
          <Row key={code} title={languageName(code)} lang={code} sub={t(available.includes(code) ? "language.on_phone" : "language.not_added")} chosen={current === code} disabled={!available.includes(code)}
            onClick={() => {
              if (code !== current) onPick(code);
              closeSheet(onClose);
            }} />
        ))}
      </div>
    </Dialog>
  );
}
