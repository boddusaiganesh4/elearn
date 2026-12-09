/** Glossary markers [[termId|display text]]: split into plain and term parts (renderers) or flatten to display text (audio, search). */
export type Part = { text: string; termId?: string };

const MARKER = /\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\|([^\]]*)\]\]/g;

export function splitMarkers(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKER)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ text: m[2], termId: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export const plainText = (text: string) => text.replace(MARKER, "$2");
