"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import type { SourceView } from "@/lib/types";

const size = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const pages = (n: number) => (n === 1 ? t("pageOne") : t("pagesN", { n }));

/** The chapter's uploaded files. The latest one is what the draft is made from; earlier ones are folded away. */
export function SourceList({ sources, onView }: { sources: SourceView[]; onView?: (s: SourceView) => void }) {
  const [all, setAll] = useState(false);
  const newest = [...sources].reverse();
  const older = newest.length - 1;
  return (
    <>
      <ul className="source-list" aria-label={t("sourceFiles")}>
        {(all ? newest : newest.slice(0, 1)).map((s) => (
          <li key={s.sourceId} className={s.latest ? "used" : undefined}>
            <Icon name={s.filename?.toLowerCase().endsWith(".pdf") ? "pdf" : "file"} className={s.filename?.toLowerCase().endsWith(".pdf") ? "is-pdf" : undefined} />
            <span>
              <strong>{s.filename ?? t("sourceGone")}</strong>
              {s.filename && <small>{[s.pages ? pages(s.pages) : "", s.bytes ? size(s.bytes) : ""].filter(Boolean).join(" • ")}</small>}
              {s.latest && <span className="chip sel">{t("sourceUsed")}</span>}
              {onView && s.filename && s.kind && s.kind !== "txt" && <button type="button" className="small" onClick={() => onView(s)}><Icon name="eye" size={16} />{t("viewPdf")}<span className="sr-only"> {s.filename}</span></button>}
            </span>
          </li>
        ))}
      </ul>
      {older > 0 && (
        <button type="button" className="small ghost source-older" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("hideOlder") : <><Icon name="plus" size={16} /> {t("olderFiles", { n: older })}</>}
        </button>
      )}
    </>
  );
}
