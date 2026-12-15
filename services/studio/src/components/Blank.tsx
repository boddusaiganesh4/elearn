import Link from "next/link";
import { t } from "@/i18n";
import { ErrorAlert } from "@/components/common";
import { Icon, type IconName } from "@/components/icons";
import { ApiProblem } from "@/lib/web/api";
import "./blank.css";

/** Nothing to show: say what will appear here and how to get it, with at most two next steps. */
export function Blank({ icon, title, level = 3, children, actions }: {
  icon: IconName; title: string; level?: 1 | 2 | 3; children?: React.ReactNode; actions?: React.ReactNode;
}) {
  const Title = `h${level}` as "h1";
  return (
    <div className="blank">
      <span className="blank-icon" aria-hidden="true"><Icon name={icon} size={26} /></span>
      <Title>{title}</Title>
      {children && <div className="blank-text">{children}</div>}
      {actions && <div className="blank-actions">{actions}</div>}
    </div>
  );
}

/** A page that could not load. "Not found" gets a plain explanation; anything else keeps the error message. */
export function PageProblem({ error, backHref = "/", backLabel = t("navClasses") }: { error: unknown; backHref?: string; backLabel?: string }) {
  const back = <Link className="btn primary" href={backHref}>{backLabel}</Link>;
  if (!(error instanceof ApiProblem && error.code === "not_found")) {
    return <div className="page"><ErrorAlert error={error} /><p>{back}</p></div>;
  }
  return (
    <div className="page">
      <Blank icon="search" level={1} title={t("notFoundTitle")} actions={back}><p>{t("notFoundHelp")}</p></Blank>
    </div>
  );
}
