/** Where a chapter is, and the title row of the main pages. */
import { t } from "../i18n";
import { useApp } from "../state/app";
import { stepTo } from "../state/router";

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
