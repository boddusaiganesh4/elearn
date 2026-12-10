import { ApiError, fail } from "@/lib/http";
import { regenerateBranch } from "@/lib/clients/pipeline";
import { UpstreamError } from "@/lib/upstream";
import { readDraft } from "@/lib/service/draft";
import { plainText } from "@/lib/web/markers";
import type { Draft, MindNode } from "@/lib/types";

/** Each paragraph as plain text (standard level, markers removed), as the pipeline's grounded endpoints expect. */
export const paragraphTexts = (draft: Draft) =>
  draft.content.paragraphs
    .map((p) => ({ id: p.id, text: p.sentences.map((s) => plainText(s.standard)).filter((x) => x.trim()).join(" ") }))
    .filter((p) => p.text);

/** Map a pipeline failure to the studio's problem: quota (429 with retry), unusable output (422), anything else 503. */
export function aiProblem(e: unknown, what: string): ApiError {
  if (e instanceof UpstreamError && e.problem.status === 429) {
    return new ApiError(429, "quota_exhausted", `The AI service has used today's quota. Try again later or write the ${what} yourself.`, { retryAfterSeconds: e.problem.retryAfterSeconds });
  }
  if (e instanceof UpstreamError && e.problem.status === 422) return new ApiError(422, "schema_mismatch", `The AI did not return a usable ${what}. Try again or write it yourself.`);
  return new ApiError(503, "upstream_unavailable", "The AI service is not available right now. Try again in a minute.");
}

export type BranchProposal = { branchId: string; before: MindNode[]; after: MindNode[] };

/**
 * "Regenerate this branch" (plan 5.4): ask the pipeline for a new version of one chunk (with its cards) or one card.
 * Nothing is saved: the teacher sees before and after and accepts it as a normal draft edit.
 */
export async function proposeBranch(classCode: string, chapterId: string, body: unknown): Promise<BranchProposal> {
  const b = (body ?? {}) as { nodeId?: unknown; instruction?: unknown };
  const draft = await readDraft(classCode, chapterId);
  const nodes = draft.mindmap.nodes as MindNode[];
  const node = nodes.find((n) => n.id === b.nodeId);
  if (!node) throw fail.validation("Pick a node of the mind map.", [{ path: "/nodeId", message: "is not a node of this map" }]);
  if (node.depth !== 1 && node.depth !== 2) throw fail.validation("Only a branch or a card can be regenerated, not the whole map.", [{ path: "/nodeId", message: "must be depth 1 or 2" }]);
  const instruction = typeof b.instruction === "string" ? b.instruction.trim().slice(0, 300) : "";

  const paragraphs = paragraphTexts(draft);
  let out: { nodes: Record<string, unknown>[] };
  try {
    out = await regenerateBranch({
      language: draft.content.targetLanguage,
      title: draft.content.title?.target ?? "",
      paragraphs,
      terms: draft.glossary.terms.map((t) => ({ id: t.id, en: t.en, localized: t.localized })),
      branch: { id: node.id, depth: node.depth as 1 | 2, label: node.label, paragraphIds: node.paragraphIds },
      siblings: nodes.filter((n) => n.depth === 1 && n.id !== node.id).map((n) => n.label),
      takenIds: nodes.map((n) => n.id),
      ...(instruction ? { instruction } : {}),
    });
  } catch (e) {
    throw aiProblem(e, "branch");
  }
  const valid = new Set(paragraphs.map((p) => p.id));
  const after = (out.nodes as MindNode[]).filter((n) => n.paragraphIds?.length && n.paragraphIds.every((id) => valid.has(id)));
  if (!after.length || after[0].id !== node.id) throw new ApiError(422, "schema_mismatch", "The AI did not return a usable branch. Try again or edit it by hand.");
  const before = nodes.filter((n) => n.id === node.id || n.parentId === node.id);
  return { branchId: node.id, before, after };
}
