"use client";

import Link from "next/link";
import { t } from "@/i18n";
import { Icon } from "@/components/icons";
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
  const first = g.subjects[0];
  const name = groupName(g);
  const href = groupHref(g);
  const icon = g.section ? GROUP_ICON : subjectIcon(first.subject);
  const sum = (key: "planned" | "published" | "review" | "failed") => g.subjects.reduce((n, c) => n + (c.counts?.[key] ?? 0), 0);
  const chapters = sum("planned");
  const published = sum("published");
  const students = first.counts?.sectionStudents ?? first.counts?.students ?? 0;
  const questions = g.subjects.reduce((n, c) => n + (waiting.get(c.classCode) ?? 0), 0);
  const medium = mediumOf(first.name);
  return (
    <li className={`class-tile tone-${classTone(g.grade)}`}>
      <div className="class-banner" aria-hidden="true">
        <Icon name={icon} size={30} />
        <Icon name={icon} size={84} className="banner-art" />
        <span className="grade-pill">{g.section ? `${g.grade} ${g.section}` : g.grade}</span>
      </div>
      <div className="class-body">
        <div className="class-title">
          <h3 title={name}><Link href={href}>{name}</Link></h3>
          <p>
            {g.section ? countText(g.subjects.length, "subjectsOne", "subjectsMany") : `${first.subject} • ${t("gradeN", { n: g.grade })}`}
            {" • "}{countText(students, "studentsOne", "studentsMany")}
          </p>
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
        <p className="group-progress">
          <span>{chapters ? t("publishedOfChapters", { n: published, total: chapters }) : t("noChaptersYet")}</span>
          <span className="meter" aria-hidden="true"><span style={{ width: `${chapters ? (published / chapters) * 100 : 0}%` }} /></span>
        </p>
        <p className="class-waiting"><Waiting questions={questions} review={sum("review")} failed={sum("failed")} quiet /></p>
        <div className="class-actions">
          <Link className="btn open-class" href={href}>{t("openClass")}<span className="sr-only">: {name}</span><Icon name="arrow" size={18} /></Link>
        </div>
      </div>
    </li>
  );
}
