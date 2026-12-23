import type { Draft } from "@/lib/types";

export type FlagFilter = "open" | "resolved" | "all";

export type FlagRow = {
  id: string;
  kind: string;
  message: string;
  resolved: boolean;
  paragraphId?: string;
  sentenceId?: string;
  blocking: boolean;
};

const BLOCKING = new Set(["number_mismatch", "equation_mismatch", "missing_citation", "page_check"]);

/** Flags plus sentences marked "flagged", as one list for the side panel. */
export function flagRows(d: Draft): FlagRow[] {
  const rows: FlagRow[] = d.flags.map((f) => ({
    id: f.id,
    kind: f.kind,
    message: f.message,
    resolved: !!f.resolved,
    paragraphId: f.paragraphId ?? f.sentenceId?.split(".")[0],
    sentenceId: f.sentenceId,
    blocking: BLOCKING.has(f.kind),
  }));
  for (const p of d.content.paragraphs) {
    for (const s of p.sentences) {
      if (s.status === "flagged") rows.push({ id: `sentence-${s.id}`, kind: "flagged_sentence", message: "Marked as needing a check", resolved: false, paragraphId: p.id, sentenceId: s.id, blocking: true });
    }
  }
  return rows;
}

export function filterFlags(rows: FlagRow[], filter: FlagFilter, kind?: string): FlagRow[] {
  return rows.filter((r) => (filter === "all" || (filter === "open" ? !r.resolved : r.resolved)) && (!kind || r.kind === kind));
}

export const openBlockers = (rows: FlagRow[]) => rows.filter((r) => r.blocking && !r.resolved).length;

export function flagCountByParagraph(rows: FlagRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) if (!r.resolved && r.paragraphId) out.set(r.paragraphId, (out.get(r.paragraphId) ?? 0) + 1);
  return out;
}
