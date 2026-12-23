import Link from "next/link";
import { t } from "@/i18n";
import { Delivery } from "@/components/PublishStep";
import type { ChapterProject } from "@/lib/types";

/** A chapter published from another class has nothing to edit here: this says so and links to the original. */
export function CopyNotice({ chapter }: { chapter: ChapterProject }) {
  const from = chapter.linkedFrom!;
  return (
    <section className="card stack">
      <h2>{t("copyTitle", { name: from.name ?? t("copyOther") })}</h2>
      <p className="muted">{t("copyHelp")}</p>
      {chapter.publishedVersion && <p>{t("publishedVersion", { v: chapter.publishedVersion })}</p>}
      {chapter.delivery && <Delivery {...chapter.delivery} />}
      <p><Link className="btn primary" href={`/classes/${from.classCode}/chapters/${chapter.chapterId}`}>{t("copyOpen")}</Link></p>
    </section>
  );
}
