import type { CSSProperties } from "react";
import { art, type ArtName, type Cover } from "@design/covers";

/**
 * The colours of the app. A subject's pages use the subject's colours and drawing; a chapter is shown with the cover the
 * teacher's website gave it (design/covers.ts), so both show the same one. The voice bubble uses these too.
 */
export { art, type ArtName, type Cover };

export interface Look {
  sky: string;
  /** The colour the sky moves towards from the first chapter to the last. */
  alt: string;
  sea: string;
  light: string;
  accent: string;
}
interface Theme {
  look: Look;
  /** The subject's own object. */
  art: ArtName;
}

const THEMES: [RegExp, Theme][] = [
  [/math|algebra|geometr|arithmetic/i, { look: { sky: '#2b5be0', alt: '#4648c9', sea: '#0c1d5e', light: '#c3d4ff', accent: '#ff9d6b' }, art: 'solids' }],
  [/social|histor|geograph|civic|politic|econom/i, { look: { sky: '#b04c0b', alt: '#99581a', sea: '#4b1d03', light: '#ffd6ad', accent: '#7fe0ef' }, art: 'globe' }],
  [/biolog|botan|zoolog/i, { look: { sky: '#0c6f8f', alt: '#0b7d63', sea: '#04303f', light: '#a8e6ff', accent: '#ffd257' }, art: 'leaf' }],
  [/scien|physic|chemi|environment|evs/i, { look: { sky: '#0b7d63', alt: '#14707f', sea: '#04382d', light: '#a9f0d4', accent: '#ffd257' }, art: 'flask' }],
  [/hindi|telugu|tamil|kannada|marathi|urdu|sanskrit|bengali|malayalam|gujarati|punjabi|odia/i, { look: { sky: '#6d3fc4', alt: '#8a3aa8', sea: '#28105a', light: '#dccbff', accent: '#ffc2dd' }, art: 'lotus' }],
  [/english|language|literature/i, { look: { sky: '#bf2c59', alt: '#a83277', sea: '#520a27', light: '#ffc9d8', accent: '#ffd36b' }, art: 'book' }],
];
/** Any other subject, and the pages of the app itself. */
const GENERAL: Theme = { look: { sky: '#1f4fd8', alt: '#4648c9', sea: '#0b1d5c', light: '#b9ceff', accent: '#ffd257' }, art: 'book' };

export const themeOf = (subject: string): Theme => THEMES.find(([re]) => re.test(subject))?.[1] ?? GENERAL;

/** The colours for the class `look` (styles/look.css): the scene, covers and buttons inside it use them. A chapter's cover wins over its subject. */
export function lookStyle(subject: string, cover?: Cover): CSSProperties {
  const { sky, sea, light, accent } = themeOf(subject).look;
  return { "--sky": cover?.sky ?? sky, "--sea": cover?.sea ?? sea, "--light": cover?.light ?? light, "--glow": cover?.glow ?? accent } as CSSProperties;
}
