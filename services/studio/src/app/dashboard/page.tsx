"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { t, type Key } from "@/i18n";
import { Loading } from "@/components/common";
import { Art, coverFrom, coverVars, subjectCover } from "@/components/flow/Cover";
import { Icon, type IconName } from "@/components/icons";
import { useNewThings } from "@/components/NewThings";
import { fullDate, relativeTime, ScrollArea } from "@/components/ui";
import { classTone } from "@/lib/web/classTheme";
import { countText, groupClasses, groupHref, groupName, type ClassGroup } from "@/lib/web/groups";
import { classRoleOf, useMe } from "@/lib/web/me";
import { attentionItems, useOverview, type Attention, type AttentionKind } from "@/lib/web/overview";
import type { ChapterStatus, Overview, OverviewChapter } from "@/lib/types";
import "./home.css";

const ACTIONS: Record<string, Key> = {
  password_changed: "audit_password_changed", password_reset_requested: "audit_password_reset_requested", password_reset: "audit_password_reset",
  user_created: "audit_user_created", user_updated: "audit_user_updated", member_added: "audit_member_added", member_removed: "audit_member_removed", account_deleted: "audit_account_deleted", roster_exported: "audit_roster_exported",
  class_created: "audit_class_created", chapter_created: "audit_chapter_created", source_uploaded: "audit_source_uploaded", draft_generated: "audit_draft_generated",
  draft_saved: "audit_draft_saved", chapter_restarted: "audit_chapter_restarted", approved: "audit_approved", build_started: "audit_build_started",
  published: "audit_published", reply_sent: "audit_reply_sent", class_deleted: "audit_class_deleted", chapter_deleted: "audit_chapter_deleted",
  textbook_saved: "audit_textbook_saved", textbook_deleted: "audit_textbook_deleted",
};

/** The picture beside each kind of thing that happened. */
const FEED_ICON: Record<string, IconName> = {
  reply_sent: "chat", published: "tick", approved: "check", draft_generated: "sparkle", draft_saved: "pen", source_uploaded: "upload",
  chapter_created: "file", chapter_restarted: "refresh", chapter_deleted: "trash", build_started: "headphones", class_created: "cap",
  class_deleted: "trash", member_added: "people", member_removed: "people", user_created: "accounts", user_updated: "accounts",
};

/** What the button on a waiting item says, and the colour down its side. */
const NEEDS: Record<AttentionKind, { action: Key; tone: string }> = {
  questions: { action: "actReply", tone: "var(--error)" },
  failed: { action: "actFix", tone: "var(--error)" },
  review: { action: "actReview", tone: "#b7791f" },
  approved: { action: "actBuild", tone: "var(--primary)" },
  built: { action: "actPublish", tone: "var(--primary)" },
  working: { action: "actWatch", tone: "var(--border)" },
  accounts: { action: "actVerify", tone: "#8b4fd8" },
  messages: { action: "actRead", tone: "#8b4fd8" },
  flagged: { action: "insFixSentence", tone: "#8b4fd8" },
};
const ITEM_ICON: Partial<Record<AttentionKind, IconName>> = { questions: "chat", accounts: "navPeople", messages: "mail", flagged: "flag" };

/** What waits is read by kind: the same sort of job together, each row saying only what differs. */
type NeedGroup = "questions" | "chapters" | "confusing" | "school";
const GROUP_OF: Record<AttentionKind, NeedGroup> = {
  questions: "questions", failed: "chapters", review: "chapters", approved: "chapters", built: "chapters", working: "chapters", flagged: "confusing", accounts: "school", messages: "school",
};
const GROUP_LABEL: Record<NeedGroup, Key> = { questions: "groupQuestions", chapters: "groupChapters", confusing: "groupConfusing", school: "groupSchool" };

const FILTERS = {
  all: null,
  chapters: ["chapter_created", "source_uploaded", "draft_generated", "draft_saved", "chapter_restarted", "chapter_deleted", "textbook_saved", "textbook_deleted"],
  publishing: ["approved", "build_started", "published"],
  people: ["class_created", "class_deleted", "member_added", "member_removed", "user_created", "user_updated", "reply_sent"],
} as const;
type Filter = keyof typeof FILTERS;
const FILTER_LABEL: Record<Filter, Key> = { all: "filterAllEvents", chapters: "filterChapterEvents", publishing: "filterPublishEvents", people: "filterPeopleEvents" };

/** The seven steps of a chapter, and the one each status is waiting on. */
const STEPS: Key[] = ["stepSources", "stepDraft", "stepReview", "stepApprove", "stepBuild", "stepPreview", "stepPublish"];
const STEP_AT: Record<ChapterStatus, number> = { created: 0, sources_added: 0, drafting: 1, draft_ready: 2, in_review: 2, approved: 4, building: 4, built: 5, failed: 1, published: 7 };

const LATER = "studio.later";
/** Put off until the browser tab is closed. The words are part of the name, so a new question brings the item back. */
const laterId = (i: Attention) => `${i.key}|${i.title}`;
const readLater = (): string[] => {
  try { return JSON.parse(window.sessionStorage.getItem(LATER) ?? "[]") as string[]; } catch { return []; }
};

export default function Dashboard() {
  const me = useMe();
  const { data } = useOverview();
  if (!me || !data) return <div className="page"><Loading /></div>;
  return <Home name={me.name.split(" ")[0]} data={data} />;
}

/** Shown only once the data is in, so it is never drawn on the server: the time of day and what was put off are the browser's. */
function Home({ name, data }: { name: string; data: Overview }) {
  const me = useMe();
  const make = useNewThings();
  const [later, setLater] = useState<string[]>(readLater);
  const [leaving, setLeaving] = useState("");

  const keep = (next: string[]) => {
    setLater(next);
    try { window.sessionStorage.setItem(LATER, JSON.stringify(next)); } catch { /* put off for this view only */ }
  };
  const all = attentionItems(data);
  const items = all.filter((i) => !later.includes(laterId(i)));
  const waiting = items.filter((i) => i.tone !== "work").length;
  const now = new Date();
  const hello: Key = now.getHours() < 12 ? "goodMorning" : now.getHours() < 17 ? "goodAfternoon" : "goodEvening";
  const subjects = new Map(data.classes.map((c) => [c.classCode, c]));
  // The chapter worked on most recently that is not finished, in a class this person works in.
  const resume = data.chapters.find((c) => c.status !== "published" && classRoleOf(me, c.classCode));

  const putOff = (i: Attention) => {
    setLeaving(i.key);
    window.setTimeout(() => { keep([...later, laterId(i)]); setLeaving(""); }, 250);
  };

  return (
    <div className="page hm">
      <section className="a-banner hm-banner a-in">
        <Art name="bulb" className="b1 a-float" />
        <Art name="book" className="b2 a-float" />
        <p className="hm-date">{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1>{t(hello, { name })}</h1>
        <p>{waiting ? countText(waiting, "todayOne", "todayN") : t(make.canCreate && make.nowhere ? "homeFirstClass" : "allCaughtUp")}</p>
        <div className="a-banner-actions">
          {make.canCreate && <button type="button" className="btn a-white" onClick={make.nowhere ? make.newClass : make.addChapter}><Icon name="plus" size={18} />{t(make.nowhere ? "newClass" : "newAddChapter")}</button>}
        </div>
      </section>

      <div className="hm-cols">
        <div className="hm-col">
          <Needs items={items} subjects={subjects} leaving={leaving} waiting={waiting} putAway={all.length - items.length} onLater={putOff} onRestore={() => keep([])} />
          {resume && <Resume chapter={resume} name={subjects.get(resume.classCode)?.name ?? resume.classCode} subject={subjects.get(resume.classCode)?.subject ?? ""} />}
        </div>

        <div className="hm-col">
          <Classes data={data} onCreate={make.canCreate ? make.newClass : undefined} />
          <Feed data={data} />
        </div>
      </div>
      {make.dialog}
    </div>
  );
}

type Subjects = Map<string, Overview["classes"][number]>;

/** Everything waiting for the person, grouped by kind, in a card that scrolls. */
function Needs({ items, subjects, leaving, waiting, putAway, onLater, onRestore }: {
  items: Attention[]; subjects: Subjects; leaving: string; waiting: number; putAway: number; onLater: (i: Attention) => void; onRestore: () => void;
}) {
  const [only, setOnly] = useState<NeedGroup | "all">("all");
  const groups = [...new Set(items.map((i) => GROUP_OF[i.kind]))];
  // The chosen kind may just have been emptied by "Later": then everything shows again.
  const pick = only !== "all" && groups.includes(only) ? only : "all";
  const inGroup = (g: NeedGroup) => items.filter((i) => GROUP_OF[i.kind] === g);

  return (
    <section className="a-card hm-inbox a-in" style={{ "--i": 1 } as CSSProperties} aria-labelledby="need-h">
      <div className="a-card-head">
        <h2 id="need-h">{t("needsYou")}</h2>
        {waiting > 0 && <span className="a-count">{waiting}</span>}
        {putAway > 0 && <button type="button" className="a-quiet a-end" onClick={onRestore}>{t("showPutOff")}</button>}
      </div>
      {items.length === 0 ? (
        <div className="a-empty"><Art name="lotus" /><h3>{t("homeClear")}</h3><p>{t("homeClearHelp")}</p></div>
      ) : (
        <>
          {groups.length > 1 && (
            <div className="hm-filters" role="group" aria-label={t("needFilter")}>
              {(["all", ...groups] as const).map((g) => (
                <button key={g} type="button" aria-pressed={pick === g} onClick={() => setOnly(g)}>
                  {t(g === "all" ? "filterEverything" : GROUP_LABEL[g])}<b>{g === "all" ? items.length : inGroup(g).length}</b>
                </button>
              ))}
            </div>
          )}
          <ScrollArea label={t("needsYou")} max={520} resetKey={pick}>
            {groups.filter((g) => pick === "all" || g === pick).map((g) => (
              <div key={g} className="hm-group">
                <h3>{t(GROUP_LABEL[g])}</h3>
                <ul>
                  {inGroup(g).map((i) => <NeedRow key={i.key} item={i} subject={i.classCode ? subjects.get(i.classCode) : undefined} leaving={leaving === i.key} onLater={() => onLater(i)} />)}
                </ul>
              </div>
            ))}
          </ScrollArea>
        </>
      )}
    </section>
  );
}

/** One thing to do. The whole row opens it; "Later" puts it away until the tab is closed. */
function NeedRow({ item, subject, leaving, onLater }: { item: Attention; subject?: Overview["classes"][number]; leaving: boolean; onLater: () => void }) {
  const group = GROUP_OF[item.kind];
  const head = group === "questions" ? item.detail : group === "chapters" ? item.name ?? item.title : item.quote ? `“${item.quote}”` : item.title;
  return (
    <li className={`hm-row${group === "confusing" ? " quoted" : ""}${leaving ? " gone" : ""}`} style={{ "--tone": NEEDS[item.kind].tone } as CSSProperties}>
      <Lead item={item} subject={subject?.subject} />
      <div className="hm-what">
        <Link className="hm-open" href={item.href}>
          <span className="sr-only">{t(NEEDS[item.kind].action)}: </span>
          <span className="hm-head" lang={item.quote ? subject?.language : undefined}>{head}</span>
        </Link>
        <p className="hm-why">
          {group === "questions" && <><span className="hm-pill">{countText(item.count ?? 0, "questionCountOne", "questionCountN")}</span>{t("waitingForReply")}</>}
          {group === "chapters" && <>{item.state && <span className="hm-pill">{t(item.state)}</span>}{item.detail}</>}
          {group === "confusing" && <><span className="hm-pill">{t("studentsN", { n: item.count ?? 0 })}</span>{item.where}</>}
          {group === "school" && item.detail}
        </p>
      </div>
      <span className="hm-act">
        <button type="button" className="hm-later" onClick={onLater} title={t("putOff")}><Icon name="clock" size={18} /><span className="sr-only">{t("putOff")}: {item.title}</span></button>
        <span className="hm-go" aria-hidden="true"><span>{t(NEEDS[item.kind].action)}</span><Icon name="arrow" size={15} /></span>
      </span>
    </li>
  );
}

/** A chapter wears its cover; everything else has a sign for what it is. */
function Lead({ item, subject }: { item: Attention; subject?: string }) {
  const icon = ITEM_ICON[item.kind];
  if (icon) return <span className="a-ic" aria-hidden="true"><Icon name={icon} size={22} /></span>;
  const cover = coverFrom(item.cover) ?? subjectCover(subject ?? "");
  return <span className="a-cover" style={coverVars(cover)} aria-hidden="true"><Art name={cover.art} /></span>;
}

function Resume({ chapter, name, subject }: { chapter: OverviewChapter; name: string; subject: string }) {
  const at = STEP_AT[chapter.status];
  const cover = coverFrom(chapter.cover) ?? subjectCover(subject);
  return (
    <section className="a-card hm-resume a-in" style={{ "--i": 3 } as CSSProperties} aria-labelledby="resume-h">
      <span className="a-cover" style={coverVars(cover)} aria-hidden="true"><Art name={cover.art} /></span>
      <div>
        <small>{t("pickUp")}</small>
        <h2 id="resume-h">{chapter.title}</h2>
        <p>{t(STEPS[Math.min(at, 6)])} · {name}</p>
        <ol className="hm-steps" aria-label={t("stepOfSeven", { n: Math.min(at + 1, 7) })}>
          {STEPS.map((s, k) => <li key={s} className={k < at ? "done" : k === at ? "now" : ""} title={t(s)} />)}
        </ol>
      </div>
      <Link className="btn primary" href={`/classes/${chapter.classCode}/chapters/${chapter.chapterId}`}>{t("continueStep")}<span className="sr-only">: {chapter.title}</span><Icon name="arrow" size={16} /></Link>
    </section>
  );
}

/** Each class: how far its latest chapter has reached, and how much of it is live. */
function Classes({ data, onCreate }: { data: Overview; onCreate?: () => void }) {
  const groups = groupClasses(data.classes);
  const published = data.classes.reduce((n, c) => n + (c.counts?.published ?? 0), 0);
  const chapters = data.classes.reduce((n, c) => n + (c.counts?.chapters ?? 0), 0);
  const students = data.newStudents ? t("studentsAllNew", { n: data.students, added: data.newStudents }) : t("studentsAll", { n: data.students });

  /** The class's newest published chapter across its subjects. */
  const reachOf = (g: ClassGroup) => {
    const mine = new Set(g.subjects.map((c) => c.classCode));
    const newest = data.chapters.find((c) => c.publishedVersion && mine.has(c.classCode));
    return newest && data.reach.find((r) => r.classCode === newest.classCode && r.chapterId === newest.chapterId);
  };

  return (
    <section className="a-card a-in" style={{ "--i": 2 } as CSSProperties} aria-labelledby="classes-h">
      <div className="a-card-head"><h2 id="classes-h">{t("yourClasses")}</h2><Link href="/">{t("seeAll")}</Link></div>
      {groups.length === 0 ? (
        <div className="a-empty"><Art name="book" /><p>{t("classesEmpty")}</p>{onCreate && <button type="button" className="primary" onClick={onCreate}>{t("newClass")}</button>}</div>
      ) : (
        <>
          <p className="hm-sum">{students} · {t("liveOf", { n: published, total: chapters })}</p>
          <ScrollArea label={t("yourClasses")} max={330}>
          <ul className="hm-classes">
            {groups.map((g) => {
              const reach = reachOf(g);
              const pct = reach?.students ? Math.round((reach.have / reach.students) * 100) : 0;
              const done = g.subjects.reduce((n, c) => n + (c.counts?.published ?? 0), 0);
              const total = g.subjects.reduce((n, c) => n + (c.counts?.chapters ?? 0), 0);
              const drawing = g.subjects.length > 1 ? "book" : subjectCover(g.subjects[0].subject).art;
              return (
                <li key={g.key}>
                  <Link className={`tone-${classTone(g.subjects[0])}`} href={groupHref(g)}>
                    <span className="a-cover" aria-hidden="true"><Art name={drawing} /></span>
                    <span className="hm-name">
                      <strong>{groupName(g)}</strong>
                      <small>{reach ? t("reachHave", { have: reach.have, n: reach.students }) : t("reachNone")}</small>
                      {total > 0 && <small>{t("liveOf", { n: done, total })}</small>}
                    </span>
                    <span className="a-ring" style={{ "--p": pct } as CSSProperties} aria-hidden="true"><b>{pct}%</b></span>
                  </Link>
                </li>
              );
            })}
          </ul>
          </ScrollArea>
        </>
      )}
    </section>
  );
}

function Feed({ data }: { data: Overview }) {
  const [filter, setFilter] = useState<Filter>("all");
  const names = new Map(data.classes.map((c) => [c.classCode, c.name]));
  const titles = new Map(data.chapters.map((c) => [`${c.classCode}/${c.chapterId}`, c.title]));
  const wanted: readonly string[] | null = FILTERS[filter];
  const found = data.activity.filter((a) => !wanted || wanted.includes(a.action));

  return (
    <section className="a-card a-in" style={{ "--i": 4 } as CSSProperties} aria-labelledby="act-h">
      <div className="a-card-head hm-feed-head">
        <h2 id="act-h">{t("recentActivity")}</h2>
        <select aria-label={t("filterEvents")} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          {(Object.keys(FILTERS) as Filter[]).map((f) => <option key={f} value={f}>{t(FILTER_LABEL[f])}</option>)}
        </select>
      </div>
      {found.length === 0 ? <p className="muted">{t("activityNone")}</p> : (
        <ScrollArea label={t("recentActivity")} max={420} resetKey={filter}>
        <ul className="hm-feed" key={filter}>
          {found.map((a, i) => (
            <li key={`${a.at}-${i}`}>
              <span aria-hidden="true"><Icon name={FEED_ICON[a.action] ?? "history"} size={15} /></span>
              <p>
                <strong>{a.userName}</strong> · {ACTIONS[a.action] ? t(ACTIONS[a.action]) : a.action.replaceAll("_", " ")}
                <small>
                  {[a.chapterId && (titles.get(`${a.classCode}/${a.chapterId}`) ?? a.chapterId), a.classCode && names.get(a.classCode)].filter(Boolean).join(" · ")}
                  {" · "}<time dateTime={a.at} title={fullDate(a.at)}>{relativeTime(a.at)}</time>
                </small>
              </p>
            </li>
          ))}
        </ul>
        </ScrollArea>
      )}
    </section>
  );
}
