"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import { MenuButton, useToast } from "@/components/ui";
import { languageName } from "@/lib/languages";
import { classTone, mediumOf, subjectIcon } from "@/lib/web/classTheme";
import { classRoleOf, useMe } from "@/lib/web/me";
import type { ClassCounts, ClassView } from "@/lib/types";

/** Where the class's chapters stand, in words. The bar above it only repeats the published share. */
function publishStatus(n: ClassCounts): string {
  if (!n.chapters) return t("unitsNone");
  const pct = Math.floor((n.published / n.chapters) * 100);
  if (n.published === n.chapters) return t("unitsAll");
  if (n.published) return t("unitsPct", { pct });
  const why = n.drafting ? "unitsDrafting" : n.review ? "unitsReview" : n.failed ? "unitsFailed" : "unitsWaiting";
  return `${pct}% • ${t(why)}`;
}

export function ClassCard({ c }: { c: ClassView }) {
  const router = useRouter();
  const toast = useToast();
  const teaches = classRoleOf(useMe(), c.classCode) === "teacher";
  const id = `class-${c.classCode}`;
  const href = `/classes/${c.classCode}`;
  const icon = subjectIcon(c.subject);
  const medium = mediumOf(c.name);
  const n = c.counts;
  const done = !!n && n.chapters > 0 && n.published === n.chapters;

  return (
    <li className={`class-tile tone-${classTone(c.grade)}`}>
      <div className="class-banner" aria-hidden="true">
        <Icon name={icon} size={30} />
        <Icon name={icon === "magnet" ? "leaf" : icon} size={84} className="banner-art" />
        <span className="grade-pill">{c.grade}</span>
      </div>
      <div className="class-body">
        <div className="class-title">
          <h2 title={c.name}><Link href={href}>{c.name}</Link></h2>
          <p>{c.subject} • {c.section ? t("gradeSection", { n: c.grade, section: c.section }) : t("gradeN", { n: c.grade })}</p>
        </div>
        <p className="class-chips-row">
          <span className="lang-chip"><Icon name="translate" size={14} />{languageName(c.language)}</span>
          <span className="code-chip">{t("codeShort")}: {c.classCode}</span>
          {medium && <span className="code-chip">{t("mediumN", { name: medium })}</span>}
          {c.textbooks?.map((b) => <span key={b.id} className="code-chip">{t("textbookN", { name: b.title })}</span>)}
        </p>
        {n && (
          <dl className="class-stats">
            <div><dt>{t("studentsTitle")}</dt><dd><Icon name="people" size={18} />{n.students}</dd></div>
            <div><dt>{t("staffShort")}</dt><dd><Icon name="people" size={18} />{n.staff}</dd></div>
            <div className="class-progress">
              <dt className="sr-only">{t("publishedChapters")}</dt>
              <dd>
                <span><strong>{n.published}</strong> <span className="muted">/ {n.chapters}</span> {t("publishedChapters")}</span>
                <span className="meter" aria-hidden="true"><span className={done ? "done" : ""} style={{ width: `${n.chapters ? (n.published / n.chapters) * 100 : 0}%` }} /></span>
                <small className={done ? "ok-text" : undefined}>{done && <Icon name="check" size={16} />}{publishStatus(n)}</small>
              </dd>
            </div>
          </dl>
        )}
        <div className="class-actions" id={id}>
          <Link className="btn open-class" href={href}>{t("openClass")}<span className="sr-only">: {c.name}</span><Icon name="arrow" size={18} /></Link>
          <Link className="btn square" href={`${href}/members`} aria-label={t("manageFor", { name: c.name })} title={t("manageMembers")}><Icon name="settings" /></Link>
          <MenuButton className="btn square" label={t("actionsFor", { name: c.name })} items={[
            ...(teaches ? [{ label: t("addChapter"), onSelect: () => router.push(`${href}?add=1`) }] : []),
            { label: t("membersTitle"), onSelect: () => router.push(`${href}/members`) },
            { label: t("insightsTitle"), onSelect: () => router.push(`${href}/insights`) },
            { label: t("cardLink"), onSelect: () => router.push(`${href}/card`) },
            { label: t("copyCode"), separatorBefore: true, onSelect: () => void navigator.clipboard?.writeText(c.classCode).then(() => toast(t("copied"))) },
          ]} />
        </div>
      </div>
    </li>
  );
}
