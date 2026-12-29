import type { IconName } from "@/components/icons";

type Tone = "teal" | "blue" | "green" | "orange" | "purple";

const SUBJECT_TONES: [RegExp, Tone][] = [
  [/math|algebra|geometry/i, "blue"],
  [/social|histor|civic|geograph|politic|econom|bio/i, "teal"],
  [/science|physic|chemi|environment|evs/i, "green"],
  [/english|literature/i, "orange"],
  [/hindi|telugu|tamil|kannada|marathi|sanskrit|language/i, "purple"],
];

/** Each subject keeps one colour in every class. Its name is always written beside it. */
export const subjectTone = (subject: string): Tone => SUBJECT_TONES.find(([re]) => re.test(subject))?.[1] ?? "blue";

const SECTION_TONES: Tone[] = ["blue", "purple", "orange", "green", "teal"];

/**
 * A class keeps its colour on every page. A grade and section has one colour, so that 6 A, 6 B and 7 A look apart;
 * a class on its own takes its subject's. Colour is never the only signal.
 */
export function classTone(c: { grade: number; section?: string; subject: string }): Tone {
  const section = c.section?.trim().toUpperCase();
  if (!section) return subjectTone(c.subject);
  return SECTION_TONES[(c.grade + section.charCodeAt(0) + 4) % SECTION_TONES.length];
}

const ICONS: [RegExp, IconName][] = [
  [/math|algebra|geometry/i, "calculator"],
  [/geograph/i, "globe"],
  [/bio/i, "dna"],
  [/environment|evs/i, "magnet"],
  [/histor|civic|social|politic|econom/i, "landmark"], // before science: "Social Science"
  [/science|physic|chemi/i, "atom"],
  [/english|hindi|telugu|tamil|kannada|marathi|language|literature/i, "pen"],
];

export const subjectIcon = (subject: string): IconName => ICONS.find(([re]) => re.test(subject))?.[1] ?? "classes";

/** "English Medium" when the class name says so. */
export const mediumOf = (name: string) => /\b([A-Za-z]+) medium\b/i.exec(name)?.[1].replace(/^./, (c) => c.toUpperCase());
