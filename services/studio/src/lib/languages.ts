/** The languages a class can teach in, as [code, English name]. */
export const LANGUAGES: [string, string][] = [
  ["hi", "Hindi"], ["kn", "Kannada"], ["ta", "Tamil"], ["te", "Telugu"], ["mr", "Marathi"], ["bn", "Bengali"],
  ["gu", "Gujarati"], ["ml", "Malayalam"], ["or", "Odia"], ["pa", "Punjabi"], ["as", "Assamese"],
];

export const languageName = (code: string): string => LANGUAGES.find(([c]) => c === code)?.[1] ?? code;
