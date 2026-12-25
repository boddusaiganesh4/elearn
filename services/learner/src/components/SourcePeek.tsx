/** Paragraphs of the chapter in a panel over the current screen: "from the chapter" without losing the place. */
import { t } from "../i18n";
import { useChapter } from "../state/chapter";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { Markup } from "./Markup";
import { pageOf } from "./pages";

export function SourceText({ ids }: { ids: string[] }) {
  const { data, level } = useChapter();
  const lang = level === "source" ? "en" : data.content.targetLanguage;
  return (
    <>
      {data.content.paragraphs
        .filter((p) => ids.includes(p.id))
        .map((p) => (
          <p key={p.id} className="quote" lang={lang}>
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

export function SourcePeek({ ids, onClose, onRead, onPage }: { ids: string[]; onClose: () => void; onRead: (id: string) => void; onPage: (n: number) => void }) {
  const { data } = useChapter();
  const page = pageOf(data.content, ids);
  return (
    <Dialog sheet title={page ? t("practice.from_page", { p: page.label }) : t("peek.title")} onClose={onClose}>
      <SourceText ids={ids} />
      <button type="button" className="btn tonal" onClick={() => onRead(ids[0])}>
        {t("peek.read")}
      </button>
      {page && (
        <button type="button" className="btn ghost" onClick={() => onPage(page.n)}>
          <Icon name="file" /> {t("page.original_n", { p: page.label })}
        </button>
      )}
    </Dialog>
  );
}
