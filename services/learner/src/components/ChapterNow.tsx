/** What to do now with a chapter, in the sea of its scene: get it, start it, go on with it, or practise again. One gold button. */
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import type { PathState } from "../lib/path";
import type { ChapterItem } from "../state/chapterItem";
import { go } from "../state/hooks";
import { chapterPath } from "../state/router";
import { Icon } from "./Icon";
import { InstallNotes } from "./InstallNotes";

/** The size of the step that is next, or where it was left. */
export function nextDetail(path: PathState): string {
  if (path.resume) return t(path.resume.id === "cards" ? "step.card_at" : "step.question_at", { n: path.resume.at + 1, total: path.resume.total });
  const next = path.steps.find((s) => s.id === path.next);
  if (!next) return "";
  return next.id === "map" ? t("step.map_todo") : t(next.pages ? "learn.size.pages" : `learn.size.${next.id}`, { n: next.total });
}

export function ChapterNow({ item }: { item: ChapterItem }) {
  const { app, pack, progress, path, step, sizes, update, prog, installing } = item;
  if (!pack) {
    const size = sizes ? sizes.core : undefined;
    return (
      <>
        {!prog && <p className="sc-note">{!app.online ? t("install.need_online") : size === undefined ? t("home.get_once") : t("home.get_note", { size: formatBytes(size) })}</p>}
        <InstallNotes item={item} />
        <button type="button" className="btn glow" disabled={!!prog || !app.online} onClick={item.install}>
          {prog ? t("book.downloading") : <><Icon name="download" /> {t(installing ? "install.resume" : "install.download")}</>}
        </button>
      </>
    );
  }
  const opened = !!progress?.opened;
  return (
    <>
      {opened && path && (
        <ol className="stages">
          {path.steps.map((x) => (
            <li key={x.id} className={x.done ? "done" : path.next === x.id ? "now" : ""}>
              {x.done && <Icon name="check" size={15} />}
              {t(`step.short.${x.id}`)}
              {x.done && <span className="sr-only">, {t("step.done")}</span>}
            </li>
          ))}
        </ol>
      )}
      {!opened && !prog && <p className="sc-note"><Icon name="check" size={18} /> {t("chapter.ready_line")}</p>}
      <InstallNotes item={item} />
      {step && path ? (
        <button type="button" className="btn glow wide" onClick={item.resume}>
          <span>{t("learn.continue")}: {t(`step.${step}`)}<small>{nextDetail(path)}</small></span>
          <Icon name="arrow" />
        </button>
      ) : opened && path ? (
        <button type="button" className="btn glow wide" onClick={() => go(chapterPath(pack.chapterId, "cards"))}>{t("home.again")} <Icon name="arrow" /></button>
      ) : (
        <button type="button" className="btn glow" onClick={item.learn}>{t("chapter.start")}</button>
      )}
      {update && <button type="button" className="btn on-sea" disabled={!!prog || !app.online} onClick={item.install}>{t("install.update")}</button>}
    </>
  );
}
