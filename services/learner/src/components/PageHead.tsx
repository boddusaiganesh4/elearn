/** The top of a library page: back one level, where you are, and the title. */
import { t } from "../i18n";
import { useApp } from "../state/app";
import { goBack, stepTo } from "../state/router";
import { Icon } from "./Icon";

export interface Crumb {
  label: string;
  to: string;
}

export function Crumbs({ items }: { items: Crumb[] }) {
  return (
    <nav className="crumbs" aria-label={t("crumbs.label")}>
      <ol>
        {items.map((c) => (
          <li key={c.to}>
            <button type="button" onClick={() => stepTo(c.to)}>{c.label}</button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The title of Subjects, Progress and You. On a phone these pages have no other bar at the top. */
export function MainHead({ title }: { title: string }) {
  const app = useApp();
  return (
    <header className="main-head">
      <h1>{title}</h1>
      {!app.online && <span className="net off phone-only" role="status">{t("net.offline")}</span>}
    </header>
  );
}

export function PageHead({ title, crumbs, lang }: { title: string; crumbs: Crumb[]; lang?: string }) {
  const app = useApp();
  return (
    <header className="lib-head">
      <button type="button" className="icon-btn ghost" aria-label={t("common.back")} onClick={goBack}>
        <Icon name="back" />
      </button>
      <div className="lib-head-text">
        <Crumbs items={crumbs} />
        <h1 lang={lang}>{title}</h1>
      </div>
      {!app.online && <span className="net off" role="status">{t("net.offline")}</span>}
    </header>
  );
}
