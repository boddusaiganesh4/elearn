import Link from "next/link";
import { t } from "@/i18n";
import { Blank } from "@/components/Blank";

export default function NotFound() {
  return (
    <div className="page">
      <Blank icon="search" level={1} title={t("notFoundTitle")} actions={<Link className="btn primary" href="/">{t("navClasses")}</Link>}>
        <p>{t("notFoundHelp")}</p>
      </Blank>
    </div>
  );
}
