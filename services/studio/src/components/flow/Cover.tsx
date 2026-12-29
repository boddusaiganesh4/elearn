"use client";

/** A chapter's cover on the website: the same drawing and colours the student app shows (design/covers.ts). */
import { useId, type CSSProperties } from "react";
import { allCovers, art, coverFrom, groupOf, type ArtName, type Cover } from "../../../../../design/covers";

export { allCovers, coverFrom, SETS, groupOf, type Cover } from "../../../../../design/covers";

/** The colours a part of the page takes from a cover (flow.css reads them). */
export const coverVars = (c: Cover): CSSProperties => ({ "--cv-sky": c.sky, "--cv-sea": c.sea, "--cv-glow": c.glow }) as CSSProperties;

/** A subject's own colour and drawing, for what is about the subject and not one chapter. */
export const subjectCover = (subject: string): Cover => coverFrom(allCovers(groupOf(subject))[0])!;

/** Decoration: a screen reader never meets it. */
export function Art({ name, className = "" }: { name: ArtName; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return <span className={`fl-art ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: art(name, id) }} />;
}

/** The small square. Without a cover (no file yet) it says so with a question mark. */
export function Swatch({ cover, className = "" }: { cover: Cover | null; className?: string }) {
  if (!cover) return <span className={`fl-swatch none ${className}`} aria-hidden="true">?</span>;
  return <span className={`fl-swatch ${className}`} style={coverVars(cover)} aria-hidden="true"><Art name={cover.art} /></span>;
}
