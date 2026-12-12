import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import type { SourceView } from "@/lib/types";

const size = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** The chapter's uploaded files. The latest one is what the draft is made from. */
export function SourceList({ sources }: { sources: SourceView[] }) {
  return (
    <ul className="source-list" aria-label={t("sourceFiles")}>
      {[...sources].reverse().map((s) => (
        <li key={s.sourceId} className={s.latest ? "used" : undefined}>
          <Icon name="file" />
          <span>
            <strong>{s.filename ?? t("sourceGone")}</strong>
            {s.filename && <small>{[s.pages ? t("sourcePages", { n: s.pages }) : "", s.bytes ? size(s.bytes) : ""].filter(Boolean).join(" · ")}</small>}
            {s.latest && <span className="chip sel">{t("sourceUsed")}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
