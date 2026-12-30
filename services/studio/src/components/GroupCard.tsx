"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import { Art, subjectCover } from "@/components/flow/Cover";
import { MenuButton, useToast } from "@/components/ui";
import { languageName } from "@/lib/languages";
import { classTone, mediumOf } from "@/lib/web/classTheme";
import { countText, groupHref, groupName, subjectTone, type ClassGroup } from "@/lib/web/groups";
import type { ArtName } from "../../../../design/covers";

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

/** A section's drawing, picked by its letter so neighbours differ. A class on its own wears its subject's. */
const SECTION_ART: ArtName[] = ["book", "lamp", "compass", "bulb", "globe", "notes"];

/** One class on the classes page: a grade and section with its subjects, or a class on its own. */
export function GroupCard({ g, waiting, at = 0 }: { g: ClassGroup; waiting: Map<string, number>; at?: number }) {
  const router = useRouter();
  const toast = useToast();
  const first = g.subjects[0];
  const name = groupName(g);
  const href = groupHref(g);
  const sum = (key: "chapters" | "published" | "review" | "failed") => g.subjects.reduce((n, c) => n + (c.counts?.[key] ?? 0), 0);
  // The chapters the teacher has added, as every other page counts them; not every line of the textbooks.
  const chapters = sum("chapters");
  const published = sum("published");
  const students = first.counts?.sectionStudents ?? first.counts?.students ?? 0;
  const staff = first.counts?.sectionStaff ?? first.counts?.staff ?? 0;
  const questions = g.subjects.reduce((n, c) => n + (waiting.get(c.classCode) ?? 0), 0);
  const medium = mediumOf(first.name);
  const drawing = g.section ? SECTION_ART[(g.section.charCodeAt(0) || 0) % SECTION_ART.length] : subjectCover(first.subject).art;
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
    <li className={`cc a-in tone-${classTone(first)}`} style={{ "--i": Math.min(at + 1, 8) } as CSSProperties}>
      <div className="cc-art" aria-hidden="true">
        <Art name={drawing} />
        <span className="cc-tag">{g.section ? `${g.grade} ${g.section}` : g.grade}</span>
      </div>
      <div className="cc-more"><MenuButton label={t("cardMore", { name })} items={more}><Icon name="more" size={20} /></MenuButton></div>
      <div className="cc-body">
        <h3><Link href={href}>{name}</Link></h3>
        <p className="cc-sub">{g.section ? countText(g.subjects.length, "subjectsOne", "subjectsMany") : first.subject} · {t("gradeN", { n: g.grade })}</p>
        <p className="cc-chips">
          {g.section ? g.subjects.map((c) => (
            <Link key={c.classCode} className={`tone-${subjectTone(c.subject)}`} href={`/classes/${c.classCode}`}>{c.subject}</Link>
          )) : (
            <>
              <span><Icon name="translate" size={13} />{languageName(first.language)}</span>
              <span>{t("codeShort")}: {first.classCode}</span>
              {medium && <span>{t("mediumN", { name: medium })}</span>}
              {first.textbooks?.map((b) => <span key={b.id}>{t("textbookN", { name: b.title })}</span>)}
            </>
          )}
        </p>
        {(questions > 0 || sum("review") > 0 || sum("failed") > 0) && <p className="cc-waiting"><Waiting questions={questions} review={sum("review")} failed={sum("failed")} /></p>}
        <p className="cc-foot">
          <span><b>{students}</b> {t(students === 1 ? "flStudentWord" : "flStudentsWord")}</span>
          <span><b>{staff}</b> {t("cardStaff")}</span>
          <span>{chapters ? <><b>{published}</b> / {chapters} {t("cardPublished")}</> : t("noChaptersYet")}</span>
        </p>
        <span className="cc-bar" aria-hidden="true"><span style={{ width: `${chapters ? (published / chapters) * 100 : 0}%` }} /></span>
      </div>
    </li>
  );
}
