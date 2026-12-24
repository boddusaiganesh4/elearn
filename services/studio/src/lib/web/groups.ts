/** How the classes a teacher sees become Class → Subject: a "class" in the API is one subject of a grade and section. */
import { t, type Key } from "@/i18n";
import type { IconName } from "@/components/icons";
import { sectionKey } from "@/lib/sections";
import { classTone } from "@/lib/web/classTheme";
import type { ClassView } from "@/lib/types";

export type ClassGroup = {
  key: string;
  grade: number;
  /** Absent for a class on its own (a club, or one made before sections). */
  section?: string;
  subjects: ClassView[];
};

/** Lowest grade first; within a grade the sections in order, then the classes on their own. */
export function groupClasses(list: ClassView[]): ClassGroup[] {
  const groups = new Map<string, ClassGroup>();
  for (const c of list) {
    const key = sectionKey(c);
    const section = c.section?.trim();
    const group = groups.get(key) ?? { key, grade: c.grade, ...(section ? { section } : {}), subjects: [] };
    group.subjects.push(c);
    groups.set(key, group);
  }
  for (const g of groups.values()) g.subjects.sort((a, b) => a.subject.localeCompare(b.subject) || a.name.localeCompare(b.name));
  return [...groups.values()].sort((a, b) => a.grade - b.grade
    || Number(!a.section) - Number(!b.section)
    || (a.section ?? a.subjects[0].name).localeCompare(b.section ?? b.subjects[0].name, undefined, { numeric: true }));
}

export const groupName = (g: ClassGroup) => (g.section ? t("classGroupName", { n: g.grade, section: g.section }) : g.subjects[0].name);

/** A class on its own has one subject, so it opens straight on it. */
export const groupHref = (g: { key: string; section?: string }) => (g.section ? `/class/${encodeURIComponent(g.key)}` : `/classes/${g.key}`);

/** The name a subject's class is given when it is made from the class page. */
export const subjectClassName = (grade: number, section: string, subject: string) => `Class ${grade} ${section.trim()} ${subject.trim()}`;

/** Subjects offered when a class is made. Any other name can be typed. */
export const COMMON_SUBJECTS = ["Science", "Mathematics", "English", "Hindi", "Social Science"];

type Tone = ReturnType<typeof classTone>;
const TONES: [RegExp, Tone][] = [
  [/math|algebra|geometry/i, "blue"],
  [/social|histor|civic|geograph|politic|econom|bio/i, "teal"],
  [/science|physic|chemi|environment|evs/i, "green"],
  [/english|literature/i, "orange"],
  [/hindi|telugu|tamil|kannada|marathi|sanskrit|language/i, "purple"],
];

/** Each subject keeps one colour in every class. Its name is always written beside it. */
export const subjectTone = (subject: string): Tone => TONES.find(([re]) => re.test(subject))?.[1] ?? "blue";

export const GROUP_ICON: IconName = "cap";

export const countText = (n: number, one: Key, many: Key) => t(n === 1 ? one : many, { n });

export type Crumb = { href?: string; label: string };

/** Classes / Class 6 – A / Science, for every page below a subject. `name` stands in until the class has loaded. */
export function classCrumbs(cls: ClassView | null, classCode: string, name = classCode): Crumb[] {
  const home = { href: "/", label: t("navClasses") };
  const href = `/classes/${classCode}`;
  const section = cls?.section?.trim();
  if (!cls || !section) return [home, { href, label: cls?.name ?? name }];
  const group = { key: sectionKey(cls), section };
  return [home, { href: groupHref(group), label: t("classGroupName", { n: cls.grade, section }) }, { href, label: cls.subject }];
}
