/** The top of a library page: back one level, where you are, and the title. */
import { t } from "../i18n";
import { useApp } from "../state/app";
import { cameFrom, navigate } from "../state/router";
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
            <button type="button" onClick={() => navigate(c.to)}>{c.label}</button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHead({ title, crumbs, lang }: { title: string; crumbs: Crumb[]; lang?: string }) {
  const app = useApp();
  const up = crumbs[crumbs.length - 1].to;
  return (
    <header className="lib-head">
      <button type="button" className="icon-btn ghost" aria-label={t("common.back")} onClick={() => (cameFrom(up) ? history.back() : navigate(up))}>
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
