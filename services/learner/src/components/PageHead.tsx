import { t } from "../i18n";
import { useApp } from "../state/app";
import { goBack } from "../state/router";
import { Icon } from "./Icon";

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

/** The top of a page one step further in: a way back, and its title. */
export function PageBar({ title, back = t("common.back") }: { title: string; back?: string }) {
  const app = useApp();
  return (
    <header className="page-bar">
      <button type="button" className="icon-btn ghost" onClick={goBack} aria-label={back}><Icon name="back" /></button>
      <h1>{title}</h1>
      {!app.online && <span className="net off phone-only" role="status">{t("net.offline")}</span>}
    </header>
  );
}
