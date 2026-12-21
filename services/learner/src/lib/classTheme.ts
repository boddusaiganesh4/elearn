/** A class keeps one colour and one icon on every screen, the same way the teacher studio shows it. Colour is never the only signal. */
const TONES = ["var(--accent-5)", "var(--accent-1)", "var(--accent-2)", "var(--accent-3)", "var(--accent-4)"] as const;

/** The colour follows the grade (teal, blue, green, orange, purple), as in the studio. */
export const classTone = (grade: number): string => TONES[Math.abs(Math.trunc(grade)) % TONES.length];

const ICONS: [RegExp, string][] = [
  [/math|algebra|geometry/i, "calculator"],
  [/geograph/i, "globe"],
  [/bio/i, "dna"],
  [/environment|evs/i, "magnet"],
  [/science|physic|chemi/i, "atom"],
  [/histor|civic|social|politic|econom/i, "landmark"],
  [/english|hindi|telugu|tamil|kannada|marathi|language|literature/i, "pen"],
];

export const subjectIcon = (subject: string): string => ICONS.find(([re]) => re.test(subject))?.[1] ?? "classes";

/** "हिन्दी" or "Hindi": the language's own name in the app's language. Falls back to the code. */
export function languageName(code: string, uiLang: string): string {
  try {
    return new Intl.DisplayNames([uiLang], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}
