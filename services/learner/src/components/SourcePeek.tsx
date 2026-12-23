/** Paragraphs of the chapter in a panel over the current screen: "from the chapter" without losing the place. */
import { t } from "../i18n";
import { useChapter } from "../state/chapter";
import { Dialog } from "./Dialog";
import { Markup } from "./Markup";

export function SourceText({ ids }: { ids: string[] }) {
  const { data, level } = useChapter();
  const lang = level === "source" ? "en" : data.content.targetLanguage;
  return (
    <>
      {data.content.paragraphs
        .filter((p) => ids.includes(p.id))
        .map((p) => (
          <p key={p.id} className="peek-text" lang={lang}>
            {p.sentences.map((s) => (
              <span key={s.id}>
                {level === "source" ? s.source : <Markup text={s[level]} lang={lang} />}{" "}
              </span>
            ))}
          </p>
        ))}
    </>
  );
}

export function SourcePeek({ ids, onClose, onRead }: { ids: string[]; onClose: () => void; onRead: (id: string) => void }) {
  return (
    <Dialog sheet title={t("peek.title")} onClose={onClose}>
      <SourceText ids={ids} />
      <button type="button" className="btn ghost" onClick={() => onRead(ids[0])}>
        {t("peek.read")}
      </button>
    </Dialog>
  );
}
