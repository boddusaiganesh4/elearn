import { t } from "../i18n";
import { useApp } from "../state/app";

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
