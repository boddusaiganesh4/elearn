"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import { MenuButton, useToast } from "@/components/ui";
import { languageName } from "@/lib/languages";
import { classTone, mediumOf, subjectIcon } from "@/lib/web/classTheme";
import { countText, GROUP_ICON, groupHref, groupName, subjectTone, type ClassGroup } from "@/lib/web/groups";

/** What waits for the teacher in a class or a subject, in words. */
export function Waiting({ questions, review, failed, quiet }: { questions: number; review: number; failed: number; quiet?: boolean }) {
  if (!questions && !review && !failed) return quiet ? <span className="muted"><Icon name="tick" size={16} /> {t("nothingWaiting")}</span> : null;
  return (
    <>
      {questions > 0 && <span className="chip warn">{countText(questions, "questionsWaitingOne", "questionsWaitingMany")}</span>}
      {review > 0 && <span className="chip review">{countText(review, "draftsWaitingOne", "draftsWaitingMany")}</span>}
      {failed > 0 && <span className="chip bad">{countText(failed, "chaptersFailedOne", "chaptersFailedMany")}</span>}
    </>
  );
}

/** One class on the classes page: a grade and section with its subjects, or a class on its own. */
export function GroupCard({ g, waiting }: { g: ClassGroup; waiting: Map<string, number> }) {
  const router = useRouter();
  const toast = useToast();
  const first = g.subjects[0];
  const name = groupName(g);
  const href = groupHref(g);
  const icon = g.section ? GROUP_ICON : subjectIcon(first.subject);
  const sum = (key: "chapters" | "planned" | "published" | "drafting" | "review" | "failed") => g.subjects.reduce((n, c) => n + (c.counts?.[key] ?? 0), 0);
  const chapters = sum("planned");
  const published = sum("published");
  // Rounded down, so a class never reads 100% with a chapter still to publish.
  const percent = chapters ? Math.floor((published / chapters) * 100) : 0;
  const done = chapters > 0 && published >= chapters;
  const students = first.counts?.sectionStudents ?? first.counts?.students ?? 0;
  const staff = first.counts?.sectionStaff ?? first.counts?.staff ?? 0;
  const questions = g.subjects.reduce((n, c) => n + (waiting.get(c.classCode) ?? 0), 0);
  const medium = mediumOf(first.name);
  // Where the people of the class are kept: a tab of a grade and section, its own page for a class on its own.
  const people = g.section ? `${href}?tab=students` : `/classes/${first.classCode}/members`;
  const go = (label: string, to: string) => ({ label, onSelect: () => router.push(to) });
  const more = g.section
    ? [
        go(t("cardMenuSubjects"), href),
        go(t("cardMenuStudents"), people),
        ...g.subjects.map((c, i) => ({ ...go(t("cardMenuSubjectInsights", { subject: c.subject }), `/classes/${c.classCode}/insights`), separatorBefore: i === 0 })),
      ]
    : [
        go(t("cardMenuStudents"), people),
        go(t("cardMenuInsights"), `/classes/${first.classCode}/insights`),
        go(t("cardLink"), `/classes/${first.classCode}/card`),
        { label: t("cardMenuCopy"), separatorBefore: true, onSelect: () => void navigator.clipboard?.writeText(first.classCode).then(() => toast(t("copied"))) },
      ];
  return (
    <li className={`class-tile tone-${classTone(first)}`}>
      <div className="class-banner" aria-hidden="true">
        <Icon name={icon} size={30} />
        <Icon name={icon} size={84} className="banner-art" />
        <span className="grade-pill">{g.section ? `${g.grade} ${g.section}` : g.grade}</span>
      </div>
      <div className="class-body">
        <div className="class-title">
          <h3 title={name}><Link href={href}>{name}</Link></h3>
          <p>{g.section ? countText(g.subjects.length, "subjectsOne", "subjectsMany") : first.subject} • {t("gradeN", { n: g.grade })}</p>
        </div>
        <p className="class-chips-row">
          {g.section ? g.subjects.map((c) => (
            <Link key={c.classCode} className={`subj-chip tone-${subjectTone(c.subject)}`} href={`/classes/${c.classCode}`}><Icon name={subjectIcon(c.subject)} size={14} />{c.subject}</Link>
          )) : (
            <>
              <span className="lang-chip"><Icon name="translate" size={14} />{languageName(first.language)}</span>
              <span className="code-chip">{t("codeShort")}: {first.classCode}</span>
              {medium && <span className="code-chip">{t("mediumN", { name: medium })}</span>}
              {first.textbooks?.map((b) => <span key={b.id} className="code-chip">{t("textbookN", { name: b.title })}</span>)}
            </>
          )}
        </p>
        <ul className="class-stats">
          <li><span><Icon name="people" size={20} /><strong>{students}</strong></span><small>{t("studentsTitle")}</small></li>
          <li><span><Icon name="people" size={20} /><strong>{staff}</strong></span><small>{t("cardStaff")}</small></li>
          <li>
            <span><strong>{published}</strong> / {chapters} {t("cardPublished")}</span>
            <span className="meter" aria-hidden="true"><span className={done ? "done" : undefined} style={{ width: `${chapters ? (published / chapters) * 100 : 0}%` }} /></span>
            <small className={done ? "all-done" : undefined}>
              {done && <Icon name="tick" size={14} />}
              {sum("chapters") === 0 ? t("cardNoDrafts") : sum("drafting") + sum("review") > 0 ? t("cardPercentDrafting", { n: percent }) : t("cardPercent", { n: percent })}
            </small>
          </li>
        </ul>
        {(questions > 0 || sum("review") > 0 || sum("failed") > 0) && <p className="class-waiting"><Waiting questions={questions} review={sum("review")} failed={sum("failed")} /></p>}
        <div className="class-actions">
          <Link className="btn open-class" href={href}>{t("openClass")}<span className="sr-only">: {name}</span><Icon name="arrow" size={18} /></Link>
          <Link className="btn square" href={people} aria-label={t("cardManage", { name })} title={t("cardManage", { name })}><Icon name="settings" size={20} /></Link>
          <MenuButton className="btn square" label={t("cardMore", { name })} items={more}><Icon name="more" size={20} /></MenuButton>
        </div>
      </div>
    </li>
  );
}
