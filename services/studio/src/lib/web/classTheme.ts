import type { IconName } from "@/components/icons";

const TONES = ["teal", "blue", "green", "orange", "purple"] as const;

/** The class colour follows the grade, so a class keeps its colour on every page. Colour is never the only signal. */
export const classTone = (grade: number) => TONES[grade % TONES.length];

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
